// @vitest-environment happy-dom
// UIL-16 to UIL-21. The cause of each key moment is visible: the change, the fingerprint truth,
// plain ledger words, a sticky stepper with a hint, one vocabulary and the source of evidence.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it, test, vi } from 'vitest';
import type { Approval, Evidence, LedgerEvent } from '@crossbones/core';
import {
  DemoStepper,
  FingerprintChip,
  InlineDiff,
  LedgerTimeline,
  PersonPicker,
  ProofProvider,
  StoryHint,
  StoryHintProvider,
  approvedContent,
  changedWords,
  diffWords,
  evidenceOrigin,
  eventLabel,
  fingerprintKind,
  hashText,
  staleApprovalChanges,
  wordsChangedText,
} from './index';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function setWide(wide: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: wide,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

const before = 'Hi Professor, our files are linked below. Thank you, Group 4.';
const after = 'Hi Professor, our files are linked below. Thanks, Group 4.';

describe('UIL-16: show the change inline', () => {
  it('UIL-16: "Thank you" is struck and "Thanks" is inserted, the rest is unchanged', () => {
    const parts = diffWords(before, after);
    expect(parts.filter((p) => p.kind === 'del').map((p) => p.text)).toEqual(['Thank you']);
    expect(parts.filter((p) => p.kind === 'ins').map((p) => p.text)).toEqual(['Thanks']);
  });

  it('UIL-16: InlineDiff renders a del element and an ins element', () => {
    const { container } = render(<InlineDiff before={before} after={after} />);
    expect(container.querySelector('del')?.textContent).toBe('Thank you');
    expect(container.querySelector('ins')?.textContent).toBe('Thanks');
    expect(container.textContent).toBe(
      'Hi Professor, our files are linked below. Thank youThanks, Group 4.'
    );
  });

  it('UIL-16: one replaced phrase counts as 1 word changed, a number swap too', () => {
    expect(changedWords(before, after)).toBe(1);
    expect(changedWords('runs for 30 days.', 'runs for 45 days.')).toBe(1);
    expect(wordsChangedText(1)).toBe('1 word changed');
    expect(wordsChangedText(3)).toBe('3 words changed');
  });

  it('UIL-16: identical text has no change, two separate edits count 2, a deletion counts its words', () => {
    expect(changedWords('same text', 'same text')).toBe(0);
    expect(changedWords('a b c d e', 'a X c Y e')).toBe(2);
    expect(changedWords('keep this and that', 'keep this')).toBe(2);
  });

  it('PROP-UIL-01: same plus deleted text rebuilds the old text, same plus inserted text the new one', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), fc.string({ maxLength: 60 }), (a, b) => {
        const parts = diffWords(a, b);
        const old = parts
          .filter((p) => p.kind !== 'ins')
          .map((p) => p.text)
          .join('');
        const next = parts
          .filter((p) => p.kind !== 'del')
          .map((p) => p.text)
          .join('');
        expect(old).toBe(a);
        expect(next).toBe(b);
      }),
      { numRuns: 100 }
    );
  });

  it('UIL-16: the approved text and the stale approvals come from the ledger', () => {
    const proposed = (content: string, contentHash: string, timestamp: number): LedgerEvent =>
      ({
        type: 'ActionProposed',
        timestamp,
        actorId: 'x',
        payload: { id: 'a1', content, contentHash },
      }) as unknown as LedgerEvent;
    const events = [proposed('runs 30 days', 'h1', 1), proposed('runs 45 days', 'h2', 2)];
    expect(approvedContent(events, 'a1', 'h1')).toBe('runs 30 days');
    expect(approvedContent(events, 'a1', 'zz')).toBeUndefined();
    const approvals: Approval[] = [
      {
        id: 'p1',
        approverId: 'mina',
        subjectId: 'a1',
        subjectHash: 'h1',
        timestamp: 1,
        stale: false,
      },
      {
        id: 'p2',
        approverId: 'jun',
        subjectId: 'a1',
        subjectHash: 'h2',
        timestamp: 2,
        stale: false,
      },
    ];
    const changes = staleApprovalChanges(events, approvals, {
      id: 'a1',
      content: 'runs 45 days',
      contentHash: 'h2',
    });
    expect(changes).toEqual([
      { approverId: 'mina', before: 'runs 30 days', after: 'runs 45 days', words: 1 },
    ]);
  });
});

describe('UIL-17: the fingerprint chip tells the truth', () => {
  it('UIL-17: an item the recipient has not accepted reads "Fingerprint · <fp>"', () => {
    expect(hashText('fingerprint', '5a0dee80')).toBe('Fingerprint · 5a0dee80');
    expect(hashText('read', '5a0dee80')).toBe('Read in full · 5a0dee80');
  });

  it('UIL-17: only Accepted and Done count as read in full', () => {
    expect(fingerprintKind('New')).toBe('fingerprint');
    expect(fingerprintKind('Declined')).toBe('fingerprint');
    expect(fingerprintKind('Accepted')).toBe('read');
    expect(fingerprintKind('Done')).toBe('read');
  });

  it('UIL-17: the chip renders the fingerprint label with proof on', () => {
    render(
      <ProofProvider initial={true}>
        <FingerprintChip kind="fingerprint" fingerprint="5a0dee80" />
      </ProofProvider>
    );
    expect(screen.getByText('Fingerprint · 5a0dee80')).toBeTruthy();
  });
});

describe('UIL-18: plain words in the ledger timeline', () => {
  it('UIL-18: event types have plain labels', () => {
    expect(eventLabel('RuleLearned')).toBe('Rule learned');
    expect(eventLabel('HandoffCreated')).toBe('Handoff sent');
    expect(eventLabel('ApprovalCreated')).toBe('Approved');
    expect(eventLabel('ActionApproved')).toBe('Approved');
    expect(eventLabel('ActionExecuted')).toBe('Action ran');
    expect(eventLabel('SomethingNew')).toBe('Something new');
  });

  it('UIL-18: the timeline shows the label, not the type name', () => {
    const events = [
      { type: 'RuleLearned', timestamp: Date.now(), actorId: 'jun', hash: 'h1', payload: {} },
      { type: 'HandoffCreated', timestamp: Date.now(), actorId: 'jun', hash: 'h2', payload: {} },
    ] as unknown as LedgerEvent[];
    render(<LedgerTimeline events={events} onVerify={vi.fn()} />);
    expect(screen.getByText('Rule learned')).toBeTruthy();
    expect(screen.getByText('Handoff sent')).toBeTruthy();
    expect(screen.queryByText('RuleLearned')).toBeNull();
  });
});

describe('UIL-19: the stepper stays on screen and the card says what to do', () => {
  it('UIL-19: the stepper is sticky at the top', () => {
    const rule = /\.cb-stepper\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/position:\s*sticky/);
    expect(rule).toMatch(/top:\s*0/);
    expect(rule).toMatch(/z-index:\s*\d+/);
    expect(rule).toMatch(/background:/);
  });

  it('UIL-19: the hint "Press Next to continue" shows only on the current card', () => {
    render(
      <StoryHintProvider current="board">
        <section data-testid="board">
          <StoryHint focusKey="board" />
        </section>
        <section data-testid="gate">
          <StoryHint focusKey="gate" />
        </section>
      </StoryHintProvider>
    );
    expect(within(screen.getByTestId('board')).getByText('Press Next to continue')).toBeTruthy();
    expect(within(screen.getByTestId('gate')).queryByText('Press Next to continue')).toBeNull();
  });

  it('UIL-19: without a current card nothing shows', () => {
    render(
      <StoryHintProvider current={null}>
        <StoryHint focusKey="board" />
      </StoryHintProvider>
    );
    expect(screen.queryByText('Press Next to continue')).toBeNull();
  });
});

describe('UIL-20: one vocabulary', () => {
  const steps = [{ id: 'a', title: 'One' }];
  const handlers = { onNext: vi.fn(), onBack: vi.fn(), onReset: vi.fn() };

  it('UIL-20: the stepper badge reads "scripted demo agent" by default', () => {
    render(<DemoStepper steps={steps} index={0} {...handlers} />);
    expect(screen.getByText('scripted demo agent')).toBeTruthy();
  });

  const people = [
    { id: 'ana', name: 'Ana' },
    { id: 'ben', name: 'Ben' },
  ];

  it('UIL-20: at 900 px and wider "Viewing as" is a row of segmented buttons', () => {
    setWide(true);
    const onChange = vi.fn();
    render(<PersonPicker people={people} value="ana" onChange={onChange} />);
    const group = screen.getByRole('group', { name: 'Viewing as' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Ana', 'Ben']);
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(buttons[1] as HTMLElement);
    expect(onChange).toHaveBeenCalledWith('ben');
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('UIL-20: below 900 px "Viewing as" is a dropdown', () => {
    setWide(false);
    const onChange = vi.fn();
    render(<PersonPicker people={people} value="ana" onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: 'Viewing as' }) as HTMLSelectElement;
    expect(select.value).toBe('ana');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['Ana', 'Ben']);
    fireEvent.change(select, { target: { value: 'ben' } });
    expect(onChange).toHaveBeenCalledWith('ben');
    expect(screen.queryByRole('group', { name: 'Viewing as' })).toBeNull();
  });
});

describe('UIL-21: evidence is labelled by who added it', () => {
  const link: Evidence = { type: 'link', timestamp: 10, url: 'https://example.com/a' };
  const receipt: Evidence = { type: 'connector_receipt', timestamp: 11, receiptId: 'r-1' };
  const names = { ana: 'Ana', 'ana-agent': "Ana's AI" };
  const ev = (actorId: string, evidence: Evidence): LedgerEvent =>
    ({
      type: 'EvidenceAdded',
      timestamp: evidence.timestamp,
      actorId,
      payload: { handoffId: 'h1', evidence },
    }) as unknown as LedgerEvent;

  it('UIL-21: a link added by an agent reads "Agent-reported"', () => {
    expect(evidenceOrigin([ev('ana-agent', link)], 'h1', link, names)).toEqual({
      label: 'Agent-reported',
      byAgent: true,
    });
  });

  it('UIL-21: a link added by a person reads "Added by <Name>"', () => {
    expect(evidenceOrigin([ev('ana', link)], 'h1', link, names)).toEqual({
      label: 'Added by Ana',
      byAgent: false,
    });
  });

  it('UIL-21: a connector receipt has no origin label', () => {
    expect(evidenceOrigin([ev('ana', receipt)], 'h1', receipt, names)).toBeNull();
  });

  it('UIL-21: when no event is found the evidence stays "Agent-reported", never claimed as human', () => {
    expect(evidenceOrigin([], 'h1', link, names)).toEqual({
      label: 'Agent-reported',
      byAgent: true,
    });
  });

  it('UIL-21: evidence of another handoff is not matched', () => {
    expect(evidenceOrigin([ev('ana', link)], 'h2', link, names)?.byAgent).toBe(true);
  });
});

test('UIL-16: the inline change uses a line-through for deleted text and an underline for inserted text', () => {
  expect(css).toMatch(/\.cb-diff del\s*\{[^}]*line-through/);
  expect(css).toMatch(/\.cb-diff ins\s*\{[^}]*underline/);
});
