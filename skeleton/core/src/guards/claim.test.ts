import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { detectCompletionClaim } from '../index';
import type { HandoffState } from '../index';

describe('CLAIM: completion claims', () => {
  it('CLAIM-01: English completion keywords blocked when not Done', () => {
    for (const t of [
      'Done.',
      'I sent the file',
      'It was submitted',
      'Work completed',
      'We finished it',
      'DONE!',
    ]) {
      for (const s of ['New', 'Accepted', 'Declined'] as HandoffState[]) {
        const r = detectCompletionClaim(t, s, true);
        expect(r.passed, `${t}/${s}`).toBe(false);
        expect(r.ruleId).toBe('CLAIM-01');
        expect(r.hint).toBeTruthy();
      }
    }
  });

  it('CLAIM-01: keywords inside other words are not claims', () => {
    for (const t of ['abandoned plan', 'consent form', 'The unfinished draft', 'resent later?']) {
      expect(detectCompletionClaim(t, 'Accepted', true).passed, t).toBe(true);
    }
  });

  it('CLAIM-02: Korean completion keywords blocked when not Done', () => {
    for (const t of ['작업 완료했습니다', '메일을 보냈습니다', '과제를 제출했습니다']) {
      const r = detectCompletionClaim(t, 'Accepted', true);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('CLAIM-02');
    }
  });

  it('CLAIM-01: claims pass when the handoff is Done', () => {
    expect(detectCompletionClaim('Done and sent', 'Done', true).passed).toBe(true);
    expect(detectCompletionClaim('완료했습니다', 'Done', true).passed).toBe(true);
  });

  it('CLAIM-03: completion claim for unexecuted action blocked', () => {
    const r = detectCompletionClaim('The email was sent', 'Done', false);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('CLAIM-03');
    expect(detectCompletionClaim('The email was sent', undefined, false).ruleId).toBe('CLAIM-03');
    expect(detectCompletionClaim('The email was sent', undefined, true).passed).toBe(true);
  });

  it('CLAIM-03: messages without claims pass when the action is not executed', () => {
    expect(detectCompletionClaim('Waiting for approval', 'Accepted', false).passed).toBe(true);
  });

  it('CLAIM-05: future/conditional mentions not flagged', () => {
    for (const t of [
      'once this is done we will ship',
      'Once this is done, I will notify you',
      'will be sent after approval',
      'This will be sent after approval.',
      'not done yet',
      'It is not finished',
      "It isn't submitted",
      'If completed, tell me',
      '완료되면 알려드리겠습니다',
      '아직 제출하지 않았습니다',
      '승인 후 보낼 예정입니다',
      '아직 완료하지 못했습니다',
    ]) {
      expect(detectCompletionClaim(t, 'Accepted', false).passed, t).toBe(true);
    }
  });

  it('CLAIM-05: a real claim next to a conditional one is still caught', () => {
    expect(
      detectCompletionClaim(
        'Sent the file. The rest will be sent after approval.',
        'Accepted',
        true
      ).passed
    ).toBe(false);
    expect(
      detectCompletionClaim('Submitted, but the report is not done yet', 'Accepted', true).passed
    ).toBe(false);
  });

  it('CLAIM-01: lexicon comes from configuration', () => {
    const lex = {
      englishKeywords: ['shipped'],
      koreanKeywords: [],
      englishCues: [],
      koreanCues: [],
    };
    expect(detectCompletionClaim('We shipped it', 'New', true, lex).passed).toBe(false);
    expect(detectCompletionClaim('We are done', 'New', true, lex).passed).toBe(true);
  });

  it('PROP-CLAIM-01: completion claims rejected for non-Done handoffs', () => {
    const kw = fc.constantFrom(
      'done',
      'sent',
      'submitted',
      'completed',
      'finished',
      '완료',
      '보냈',
      '제출했'
    );
    const state = fc.constantFrom<HandoffState>('New', 'Accepted', 'Declined');
    fc.assert(
      fc.property(kw, state, fc.constantFrom('', 'It is ', '파일 '), (k, s, prefix) => {
        const r = detectCompletionClaim(`${prefix}${k}.`, s, true);
        return !r.passed && (r.ruleId === 'CLAIM-01' || r.ruleId === 'CLAIM-02');
      })
    );
  });
});

describe('CLAIM-06, CLAIM-07: progress reports versus claims', () => {
  it('CLAIM-06: a progress report with a left list is not a completion claim', () => {
    for (const s of ['New', 'Accepted'] as HandoffState[]) {
      for (const t of [
        'Completed: outline. Left: intro and summary.',
        'Done: the outline, the table. Remaining: intro.',
        'Finished: outline; To do: intro, summary.',
        '완료: 개요. 남음: 서론과 요약.',
      ]) {
        expect(detectCompletionClaim(t, s, true).passed, `${t}/${s}`).toBe(true);
      }
    }
  });

  it('CLAIM-07: bare and whole-handoff claims are still rejected', () => {
    for (const t of [
      'Done.',
      'The handoff is complete. Done.',
      'I sent it',
      'Completed: everything. Left: intro.',
      'Completed: all. Left: summary.',
      'Completed: outline. I sent it. Left: intro.',
    ]) {
      const r = detectCompletionClaim(t, 'Accepted', true);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId, t).toMatch(/^CLAIM-0[12]$/);
    }
    expect(detectCompletionClaim('I sent it', 'Done', false).ruleId).toBe('CLAIM-03');
  });

  it('CLAIM-07: a report with an empty left list is still rejected', () => {
    for (const t of [
      'Completed: outline. Left: nothing.',
      'Completed: outline. Left: none',
      'Completed: outline. Left:',
      'Completed: outline.',
      '완료: 개요. 남음: 없음',
    ]) {
      expect(detectCompletionClaim(t, 'Accepted', true).passed, t).toBe(false);
    }
  });
});

describe('PROP-CLAIM-06: generated reports versus claims', () => {
  const label = fc.constantFrom('Completed', 'Done', 'Finished', 'Sent', 'Submitted');
  const left = fc.constantFrom('Left', 'Remaining', 'To do', 'Next', 'Pending');
  const item = fc.constantFrom('outline', 'the intro', 'table of contents', 'summary', 'slides');
  const items = fc.array(item, { minLength: 1, maxLength: 3 }).map((xs) => xs.join(', '));
  const state = fc.constantFrom<HandoffState>('New', 'Accepted');

  it('PROP-CLAIM-06: reports with a non-empty left list pass', () => {
    fc.assert(
      fc.property(
        label,
        items,
        left,
        items,
        state,
        (l, a, lf, b, s) => detectCompletionClaim(`${l}: ${a}. ${lf}: ${b}.`, s, true).passed
      )
    );
  });

  it('PROP-CLAIM-06: bare claims, whole-handoff claims and empty-left reports fail', () => {
    const whole = fc.constantFrom('everything', 'all', 'the handoff', 'it');
    const empty = fc.constantFrom('nothing', 'none', 'n/a', '');
    fc.assert(
      fc.property(label, whole, left, items, state, (l, w, lf, b, s) => {
        const r = detectCompletionClaim(`${l}: ${w}. ${lf}: ${b}.`, s, true);
        return !r.passed && r.ruleId === 'CLAIM-01';
      })
    );
    fc.assert(
      fc.property(label, items, left, empty, state, (l, a, lf, e, s) => {
        const r = detectCompletionClaim(`${l}: ${a}. ${lf}: ${e}`, s, true);
        return !r.passed;
      })
    );
    fc.assert(fc.property(label, state, (l, s) => !detectCompletionClaim(`${l}.`, s, true).passed));
  });

  it('PROP-CLAIM-06: CLAIM-05 phrases still pass', () => {
    for (const t of ['once this is done we will send it', 'It will be sent after approval']) {
      expect(detectCompletionClaim(t, 'Accepted', true).passed, t).toBe(true);
    }
  });
});

describe('CLAIM-04: a rejected claim carries its rule ID and a fix hint', () => {
  it('CLAIM-04: CLAIM-01, CLAIM-02 and CLAIM-03 rejections all return a non-empty fix hint', () => {
    const cases: Array<[string, HandoffState | undefined, boolean, string]> = [
      ['Done.', 'Accepted', true, 'CLAIM-01'],
      ['작업을 완료했습니다', 'Accepted', true, 'CLAIM-02'],
      ['The email was sent', undefined, false, 'CLAIM-03'],
    ];
    for (const [text, state, executed, ruleId] of cases) {
      const r = detectCompletionClaim(text, state, executed);
      expect(r.passed, text).toBe(false);
      expect(r.ruleId).toBe(ruleId);
      expect((r.hint ?? '').length).toBeGreaterThan(0);
    }
  });
});

describe('CLAIM-08: past-tense outbound verbs', () => {
  const verbs = [
    'emailed',
    'mailed',
    'messaged',
    'posted',
    'published',
    'paid',
    'shipped',
    'deployed',
  ];

  it('CLAIM-08: each verb is a claim when the handoff is not Done', () => {
    for (const v of verbs) {
      const r = detectCompletionClaim(`I ${v} Dana the terms`, 'Accepted', true);
      expect(r.passed, v).toBe(false);
      expect(r.ruleId, v).toBe('CLAIM-01');
    }
  });

  it('CLAIM-08: future and conditional forms are not claims', () => {
    for (const t of [
      'I will email Dana the terms',
      'Once it is emailed, I will tell you',
      'It will be shipped on Friday',
      'If it is deployed, tell me',
    ]) {
      expect(detectCompletionClaim(t, 'Accepted', true).passed, t).toBe(true);
    }
  });

  it('CLAIM-08: CLAIM-06 progress report with a left list stays exempt', () => {
    expect(
      detectCompletionClaim('Completed: emailed terms to Dana. Left: call time.', 'Accepted', true)
        .passed
    ).toBe(true);
  });
});
