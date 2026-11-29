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
