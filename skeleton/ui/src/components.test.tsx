// @vitest-environment happy-dom
import { cleanup, fireEvent, render as baseRender, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Handoff, LedgerEvent } from '@crossbones/core';
import {
  ProofProvider,
  formatDateTime,
  ActivityStrip,
  AgentConsole,
  ApprovalCard,
  DemoStepper,
  ErrorLine,
  FingerprintChip,
  HandoffCard,
  HandoffDetail,
  LedgerTimeline,
  Mark,
  RuleBadge,
  StatusDot,
  Tabs,
  WithheldList,
} from './index';

// These tests cover the proof view: rule-ID chips and hashes are shown (UIL-11).
const render = (ui: ReactElement, options?: Parameters<typeof baseRender>[1]) =>
  baseRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProofProvider initial={true}>{children}</ProofProvider>
    ),
    ...options,
  });

afterEach(cleanup);

const handoff: Handoff = {
  id: 'h1',
  state: 'New',
  fromPrincipal: 'alice',
  toPrincipal: 'bob',
  summary: 'Deck draft',
  body: 'Line one.\nLine two with a long tail '.repeat(40),
  bodyHash: 'a'.repeat(64),
  fingerprint: 'aaaaaaaa',
  evidence: [],
  createdAt: 1,
  updatedAt: 1,
};

describe('HAND-01: status dot', () => {
  it.each(['New', 'Accepted', 'Done', 'Declined'] as const)(
    'HAND-01: %s shows a dot and one word',
    (s) => {
      const { container } = render(<StatusDot state={s} />);
      expect(screen.getByText(s)).toBeTruthy();
      expect(container.querySelector('.cb-dot')?.getAttribute('aria-hidden')).toBe('true');
    }
  );

  it('HAND-02: state colors match the palette', () => {
    const { container } = render(<StatusDot state="Done" />);
    const dot = container.querySelector<HTMLElement>('.cb-dot');
    // VIS-02/VIS-08: the done tone, drawn as an icon colored by CSS from --cb-done.
    expect(dot?.getAttribute('data-icon-tone')).toBe('done');
    expect(dot?.querySelector('svg')).toBeTruthy();
  });

  it('HAND-03: handoff card shows state, summary and opens by id', () => {
    const onOpen = vi.fn();
    render(
      <HandoffCard handoff={handoff} names={{ alice: 'Alice', bob: 'Bob' }} onOpen={onOpen} />
    );
    expect(screen.getByText('Deck draft')).toBeTruthy();
    expect(screen.getByText('Alice to Bob')).toBeTruthy();
    fireEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledWith('h1');
  });
});

describe('TEXT-01: handoff detail', () => {
  it('TEXT-02: shows the full body without truncation and the fingerprint', () => {
    render(<HandoffDetail handoff={handoff} onAccept={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.getByTestId('handoff-body').textContent).toBe(handoff.body);
    expect(screen.getByText('Read in full · aaaaaaaa')).toBeTruthy();
  });

  it('TEXT-06: Accept is disabled until a fingerprint is typed, then passes it', () => {
    const onAccept = vi.fn();
    render(<HandoffDetail handoff={handoff} onAccept={onAccept} onDecline={vi.fn()} />);
    const accept = screen.getByRole('button', { name: 'Accept' }) as HTMLButtonElement;
    expect(accept.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Fingerprint'), { target: { value: 'aaaaaaaa' } });
    fireEvent.click(accept);
    expect(onAccept).toHaveBeenCalledWith('aaaaaaaa');
  });

  it('HAND-04: Accept and Decline share one size class', () => {
    render(<HandoffDetail handoff={handoff} onAccept={vi.fn()} onDecline={vi.fn()} />);
    const a = screen.getByRole('button', { name: 'Accept' });
    const d = screen.getByRole('button', { name: 'Decline' });
    expect(a.classList.contains('cb-btn')).toBe(true);
    expect(d.classList.contains('cb-btn')).toBe(true);
    expect(a.getAttribute('style')).toBeNull();
    expect(d.getAttribute('style')).toBeNull();
  });

  it('TEXT-08: a fingerprint mismatch shows its rule ID badge', () => {
    render(
      <HandoffDetail
        handoff={handoff}
        error={{ ruleId: 'TEXT-08', message: 'Fingerprint mismatch' }}
        violations={['PRIV-18']}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.getByText('TEXT-08')).toBeTruthy();
    expect(screen.getByText('PRIV-18')).toBeTruthy();
  });

  it('HAND-05: no actions once the handoff is no longer New', () => {
    render(
      <HandoffDetail
        handoff={{ ...handoff, state: 'Done' }}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });
});

describe('APPR-01: approval card', () => {
  const subject = { id: 'a1', title: 'send_email', content: 'Hello', hash: 'b'.repeat(64) };

  it('APPR-01: Approve and Reject call back with the subject and share one size class', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(<ApprovalCard subject={subject} onApprove={onApprove} onReject={onReject} />);
    const a = screen.getByRole('button', { name: 'Approve' });
    const r = screen.getByRole('button', { name: 'Reject' });
    expect(a.classList.contains('cb-btn')).toBe(true);
    expect(r.classList.contains('cb-btn')).toBe(true);
    fireEvent.click(a);
    fireEvent.click(r);
    expect(onApprove).toHaveBeenCalledWith(subject);
    expect(onReject).toHaveBeenCalledWith(subject);
  });

  it('APPR-08: a stale approval shows the APPR-08 badge and offers Approve again', () => {
    render(
      <ApprovalCard
        subject={subject}
        approval={{ approverId: 'alice', subjectHash: 'c'.repeat(64), stale: false, timestamp: 1 }}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );
    expect(screen.getByTestId('stale-state').textContent).toContain('APPR-08');
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
  });

  it('APPR-09: a current approval is shown as approved without buttons', () => {
    render(
      <ApprovalCard
        subject={subject}
        approval={{ approverId: 'alice', subjectHash: subject.hash, stale: false, timestamp: 1 }}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );
    expect(screen.getByText('Approved by alice')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

describe('PRIV-18: withheld list', () => {
  const item = { sentence: 'Runway is 3 months.', recipientId: 'bob', recipientName: 'Bob' };

  it("PRIV-20: each sentence has a Don't send this to <name> action", () => {
    const onDontSend = vi.fn();
    render(<WithheldList items={[item]} onDontSend={onDontSend} />);
    expect(screen.getByText('PRIV-18')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "Don't send this to Bob" }));
    expect(onDontSend).toHaveBeenCalledWith(item);
  });

  it('PRIV-19: empty list says nothing withheld', () => {
    render(<WithheldList items={[]} onDontSend={vi.fn()} />);
    expect(screen.getByText('Nothing withheld.')).toBeTruthy();
  });
});

describe('LEDG-01: ledger timeline', () => {
  const events: LedgerEvent[] = [
    {
      type: 'HandoffCreated',
      timestamp: 0,
      actorId: 'alice',
      hash: 'h1',
      previousHash: '',
      payload: {},
    },
    {
      type: 'HandoffAccepted',
      timestamp: 60000,
      actorId: 'bob',
      hash: 'h2',
      previousHash: 'h1',
      payload: {},
    },
  ];

  it('LEDG-02: shows events in order with actor and time', () => {
    render(<LedgerTimeline events={events} names={{ alice: 'Alice' }} onVerify={vi.fn()} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]?.textContent).toContain('Handoff sent');
    expect(items[0]?.textContent).toContain('Alice');
    expect(items[0]?.textContent).toContain(formatDateTime(0));
    expect(items[1]?.textContent).toContain('Handoff accepted');
  });

  it('LEDG-03: the verify button calls back', () => {
    const onVerify = vi.fn();
    render(<LedgerTimeline events={events} onVerify={onVerify} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify chain' }));
    expect(onVerify).toHaveBeenCalledTimes(1);
  });

  it('LEDG-08: a broken chain shows the rule ID and the first broken index', () => {
    render(
      <LedgerTimeline
        events={events}
        chain={{ valid: false, brokenIndex: 1, message: 'broken' }}
        onVerify={vi.fn()}
      />
    );
    expect(screen.getByRole('alert').textContent).toContain('LEDG-08');
    expect(screen.getByRole('alert').textContent).toContain('entry 1');
  });

  it('LEDG-04: a verified chain says so', () => {
    render(
      <LedgerTimeline
        events={events}
        chain={{ valid: true, brokenIndex: null, message: 'ok' }}
        onVerify={vi.fn()}
      />
    );
    expect(screen.getByRole('status').textContent).toContain('Chain verified');
  });
});

describe('DEMO-06: honest labels and scripted pieces', () => {
  it('DEMO-06: the console labels scripted agents', () => {
    render(
      <AgentConsole
        agents={[{ id: 'alice-agent', name: "Alice's agent", scripted: true }]}
        people={[
          { id: 'alice', name: 'Alice' },
          { id: 'bob', name: 'Bob' },
        ]}
        onSend={vi.fn()}
        onInbox={vi.fn()}
      />
    );
    expect(screen.getByText('scripted demo agent')).toBeTruthy();
  });

  it('META-01: a rejected send shows the rule ID from the callback', async () => {
    const onSend = vi
      .fn()
      .mockResolvedValue({ ok: false, error: { ruleId: 'META-02', message: 'Rewrite it' } });
    render(
      <AgentConsole
        agents={[{ id: 'alice-agent', name: "Alice's agent", scripted: true }]}
        people={[
          { id: 'alice', name: 'Alice' },
          { id: 'bob', name: 'Bob' },
        ]}
        onSend={onSend}
        onInbox={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send handoff' }));
    expect(await screen.findByText('META-02')).toBeTruthy();
    expect(onSend).toHaveBeenCalledWith('alice-agent', { to: 'bob', summary: '', body: '' });
  });

  it('DEMO-05: the stepper moves and resets through callbacks', () => {
    const [onNext, onBack, onReset] = [vi.fn(), vi.fn(), vi.fn()];
    render(
      <DemoStepper
        steps={[
          { id: 'a', title: 'First' },
          { id: 'b', title: 'Second' },
        ]}
        index={0}
        onNext={onNext}
        onBack={onBack}
        onReset={onReset}
      />
    );
    expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onNext).toHaveBeenCalled();
    expect(onReset).toHaveBeenCalled();
    expect(screen.getByText('scripted demo agent')).toBeTruthy();
  });

  it('DEMO-02: the activity strip says who is doing what', () => {
    render(
      <ActivityStrip items={[{ id: 'a', name: 'Alice', kind: 'human', doing: '2 to approve' }]} />
    );
    expect(screen.getByLabelText('Who is doing what').textContent).toContain('2 to approve');
  });
});

describe('HAND-06: small parts', () => {
  it('HAND-06: rule badge, fingerprint chip, error line and mark render', () => {
    render(
      <div>
        <RuleBadge ruleId="PRIV-18" />
        <FingerprintChip fingerprint="12345678" />
        <ErrorLine error={{ ruleId: 'EVID-01', message: 'Needs evidence', hint: 'Add a link' }} />
        <Mark />
      </div>
    );
    expect(screen.getByText('PRIV-18')).toBeTruthy();
    expect(screen.getByText('Version 12345678').tagName).toBe('CODE');
    expect(screen.getByRole('alert').textContent).toContain('Add a link');
    expect(screen.getByRole('img', { name: 'Crossbones' })).toBeTruthy();
  });

  it('HAND-07: tabs switch panels', () => {
    render(
      <Tabs
        tabs={[
          { id: 'a', label: 'One', content: <p>first</p> },
          { id: 'b', label: 'Two', content: <p>second</p> },
        ]}
      />
    );
    expect(screen.getByText('first')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    expect(screen.getByText('second')).toBeTruthy();
  });

  it('HAND-08: stylesheet sets 44px tap targets and the palette', () => {
    const stylesCss = readFileSync(resolve(process.cwd(), 'skeleton/ui/src/styles.css'), 'utf8');
    const tokensCss = readFileSync(resolve(process.cwd(), 'skeleton/ui/src/tokens.css'), 'utf8');
    expect(stylesCss).toMatch(/\.cb-btn\s*{[^}]*min-height: 44px/);
    expect(stylesCss).toMatch(/\.cb-tab\s*{[^}]*min-height:\s*44px/);
    for (const c of ['#ffffff', '#f5f6f8', '#d7dce2', '#1b1f24', '#5c6570', '#c0352b', '#fdeceb']) {
      expect(tokensCss.toLowerCase()).toContain(c);
    }
    expect(stylesCss).toContain(':focus-visible');
    expect(tokensCss).toContain('--cb-focus-width:');
  });
});

describe('VIS-18: one token change reaches both apps', () => {
  it('VIS-18: the app template that new-app copies imports tokens.css before styles.css', () => {
    const main = readFileSync(resolve(process.cwd(), 'skeleton/app-template/src/main.tsx'), 'utf8');
    const tokensAt = main.indexOf('@crossbones/ui/tokens.css');
    expect(tokensAt).toBeGreaterThanOrEqual(0);
    expect(tokensAt).toBeLessThan(main.indexOf('@crossbones/ui/styles.css'));
  });
  const styles = readFileSync(resolve(process.cwd(), 'skeleton/ui/src/styles.css'), 'utf8');
  it('VIS-18: the shared stylesheet takes every color from a --cb-* token, never a hex value', () => {
    expect(styles.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(styles).toMatch(/\.cb-btn-primary\s*\{[^}]*background:\s*var\(--cb-accent\)/);
  });
  it.each(['duo-relay', 'group-gate'])(
    'VIS-18: %s sets only --cb-accent and --cb-accent-text as custom properties and imports tokens.css first',
    (app) => {
      const theme = readFileSync(resolve(process.cwd(), app, 'src/theme.css'), 'utf8');
      const props = [...theme.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
      expect([...new Set(props)].sort()).toEqual(['--cb-accent', '--cb-accent-text']);
      const main = readFileSync(resolve(process.cwd(), app, 'src/main.tsx'), 'utf8');
      const tokensAt = main.indexOf('@crossbones/ui/tokens.css');
      expect(tokensAt).toBeGreaterThanOrEqual(0);
      expect(tokensAt).toBeLessThan(main.indexOf('theme.css'));
    }
  );
});
