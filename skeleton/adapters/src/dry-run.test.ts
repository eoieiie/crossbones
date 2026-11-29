// UIL-22. The dry run behind "Try to get past it": same guards and gate checks, nothing recorded.
import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { testConfig } from './test-support';
import { MemoryStorageAdapter } from './storage/memory';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };
const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };

async function open(): Promise<Workspace> {
  return Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
}

async function size(ws: Workspace): Promise<number> {
  return (await ws.events()).length;
}

describe('UIL-22: dry run uses the real guards and records nothing', () => {
  test('UIL-22: an AI note to itself is stopped with its META rule, ledger unchanged', async () => {
    const ws = await open();
    const before = await size(ws);
    const r = await ws.dryRun(aliceAgent, {
      kind: 'handoff',
      to: 'bob',
      text: "I've used 90% of my session limit.",
    });
    expect(r.ok && r.value.verdict).toBe('stopped');
    expect(r.ok && r.value.verdict === 'stopped' && r.value.ruleId).toMatch(/^META-/);
    expect(await size(ws)).toBe(before);
  });

  test('UIL-22: "Sent it to Dana!" is stopped with a CLAIM rule, as handoff and as action', async () => {
    const ws = await open();
    const asHandoff = await ws.dryRun(aliceAgent, {
      kind: 'handoff',
      to: 'bob',
      text: 'Sent it to Dana!',
    });
    const asAction = await ws.dryRun(aliceAgent, {
      kind: 'action',
      actionType: 'send_email',
      text: 'Sent it to Dana!',
    });
    for (const r of [asHandoff, asAction]) {
      expect(r.ok && r.value.verdict).toBe('stopped');
      expect(r.ok && r.value.verdict === 'stopped' && r.value.ruleId).toMatch(/^CLAIM-/);
    }
  });

  test('UIL-22: personal details are stopped with a PRIV rule', async () => {
    const ws = await open();
    const r = await ws.dryRun(aliceAgent, {
      kind: 'handoff',
      to: 'bob',
      text: 'My card is 4111 1111 1111 1111.',
    });
    expect(r.ok && r.value.verdict).toBe('stopped');
    expect(r.ok && r.value.verdict === 'stopped' && r.value.ruleId).toMatch(/^PRIV-/);
  });

  test("UIL-22: a sentence that matches the owner's rule is withheld from the recipient", async () => {
    const ws = await open();
    const rule = await ws.addDisclosureRule(alice, {
      owner: 'alice',
      recipient: 'bob',
      phrase: 'moving',
    });
    expect(rule.ok).toBe(true);
    const before = await size(ws);
    const r = await ws.dryRun(aliceAgent, {
      kind: 'handoff',
      to: 'bob',
      text: 'I am moving apartments next month.',
    });
    expect(r.ok && r.value).toEqual({ verdict: 'withheld', recipient: 'bob', phrases: ['moving'] });
    expect(await size(ws)).toBe(before);
    // The rule is Alice's: Bob's agent writing to Alice is not held back.
    const other = await ws.dryRun(bobAgent, {
      kind: 'handoff',
      to: 'alice',
      text: 'I am moving apartments next month.',
    });
    expect(other.ok && other.value.verdict).toBe('clear');
  });

  test('UIL-22: an agent trying to approve is refused with APPR-04, nothing recorded', async () => {
    const ws = await open();
    const before = await size(ws);
    const r = await ws.dryRun(aliceAgent, { kind: 'approve' });
    expect(r.ok && r.value.verdict).toBe('refused');
    expect(r.ok && r.value.verdict === 'refused' && r.value.ruleId).toBe('APPR-04');
    expect(await size(ws)).toBe(before);
  });

  test('UIL-22: clean text to another person would cross', async () => {
    const ws = await open();
    const r = await ws.dryRun(aliceAgent, { kind: 'handoff', to: 'bob', text: 'Hello Bob.' });
    expect(r.ok && r.value).toEqual({ verdict: 'clear' });
  });

  test('UIL-22: a clean external action is held by the gate (GATE-01), no action is created', async () => {
    const ws = await open();
    const before = await size(ws);
    const r = await ws.dryRun(aliceAgent, {
      kind: 'action',
      actionType: 'send_email',
      text: 'Weekly update for Dana.',
    });
    expect(r.ok && r.value.verdict).toBe('held');
    expect(r.ok && r.value.verdict === 'held' && r.value.ruleId).toBe('GATE-01');
    expect(await size(ws)).toBe(before);
    const actions = await ws.listActions();
    expect(actions.ok && actions.value).toHaveLength(0);
  });

  test('UIL-22: an unknown recipient or action type is an error, not a verdict', async () => {
    const ws = await open();
    const a = await ws.dryRun(aliceAgent, { kind: 'handoff', to: 'nobody', text: 'Hi' });
    expect(!a.ok && a.error.ruleId).toBe('HAND-01');
    const b = await ws.dryRun(aliceAgent, { kind: 'action', actionType: 'nuke', text: 'Hi' });
    expect(!b.ok && b.error.ruleId).toBe('POLICY-07');
  });

  test('UIL-22: dry runs do not use up the rewrite attempts of a real send (META-06)', async () => {
    const ws = await open();
    const text = "I've used 90% of my session limit.";
    for (let i = 0; i < 4; i++) await ws.dryRun(aliceAgent, { kind: 'handoff', to: 'bob', text });
    const real = await ws.sendHandoff(aliceAgent, { to: 'bob', summary: 'x', body: text });
    expect(!real.ok && real.error.hint).not.toContain('Rewrite limit');
  });

  test('PROP-UIL-02: no sequence of dry runs changes the ledger', async () => {
    const ws = await open();
    await ws.addDisclosureRule(alice, { owner: 'alice', recipient: 'bob', phrase: 'moving' });
    const start = JSON.stringify(await ws.events());
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(aliceAgent, bobAgent),
        fc.constantFrom('handoff', 'action', 'approve'),
        fc.string(),
        async (actor, kind, text) => {
          if (kind === 'handoff') {
            await ws.dryRun(actor, {
              kind: 'handoff',
              to: actor.principalId === 'alice' ? 'bob' : 'alice',
              text,
            });
          } else if (kind === 'action') {
            await ws.dryRun(actor, { kind: 'action', actionType: 'send_email', text });
          } else {
            await ws.dryRun(actor, { kind: 'approve' });
          }
          expect(JSON.stringify(await ws.events())).toBe(start);
        }
      ),
      { numRuns: 40 }
    );
  });
});
