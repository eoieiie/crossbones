import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CrossbonesError, LedgerEvent, Result } from '@crossbones/core';
import {
  ActivityStrip,
  AgentConsole,
  DemoStepper,
  ErrorLine,
  LedgerTimeline,
  Mark,
  Tabs,
  WithheldList,
  type ChainView,
  type WorkspaceClient,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
import { appName } from '../app.config';
import { ApprovalQueue } from './screens/ApprovalQueue';
import { Inbox } from './screens/Inbox';

const STEPS = [
  { id: 'inbox', title: 'Open the Inbox and read a New handoff in full' },
  { id: 'accept', title: 'Type the fingerprint to accept it' },
  { id: 'approve', title: 'Approve the pending email in Approvals' },
  { id: 'verify', title: 'Verify the chain in Ledger' },
];

export function App({ client }: { client: WorkspaceClient }) {
  const [snap, setSnap] = useState<WorkspaceSnapshot | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [chain, setChain] = useState<ChainView | null>(null);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [human, setHuman] = useState(client.humanId);
  const [step, setStep] = useState(0);

  const refresh = useCallback(async () => {
    const [s, l] = await Promise.all([client.snapshot(), client.ledger()]);
    if (s.ok) setSnap(s.value);
    else setError(s.error);
    if (l.ok) setEvents(l.value);
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const act = useCallback(
    async (run: () => Promise<Result<unknown>>) => {
      const r = await run();
      setError(r.ok ? null : r.error);
      await refresh();
    },
    [refresh]
  );

  const names = useMemo(
    () => Object.fromEntries((snap?.people ?? []).map((p) => [p.id, p.name])),
    [snap]
  );

  if (!snap)
    return (
      <p className="cb-app" role="status">
        {error ? <ErrorLine error={error} /> : 'Loading'}
      </p>
    );

  const pending = snap.actions.filter((a) => a.status === 'pending').length;
  const withheld = snap.withheld
    .filter((w) => w.owner === human)
    .map((w) => ({
      sentence: w.sentence,
      recipientId: w.recipient,
      recipientName: names[w.recipient] ?? w.recipient,
    }));

  const tabs = [
    {
      id: 'inbox',
      label: 'Inbox',
      content: (
        <Inbox
          humanId={human}
          handoffs={snap.handoffs}
          names={names}
          error={error}
          onAccept={(id, fp) => void act(() => client.accept(id, fp))}
          onDecline={(id) => void act(() => client.decline(id))}
        />
      ),
    },
    {
      id: 'approvals',
      label: 'Approvals',
      content: (
        <ApprovalQueue
          actions={snap.actions}
          approvals={snap.approvals}
          onApprove={(s) => void act(() => client.approve(s.id, s.hash))}
          onReject={(s) => void act(() => client.reject(s.id))}
          onRun={(id) => void act(() => client.execute(id))}
        />
      ),
    },
    {
      id: 'withheld',
      label: 'Withheld',
      content: (
        <WithheldList
          items={withheld}
          onDontSend={(w) => void act(() => client.dontSend(w.recipientId, w.sentence))}
        />
      ),
    },
    {
      id: 'ledger',
      label: 'Ledger',
      content: (
        <LedgerTimeline
          events={events}
          names={names}
          chain={chain}
          onVerify={() =>
            void client.verify().then((v) => {
              if (v.ok) setChain(v.value);
              else setError(v.error);
            })
          }
        />
      ),
    },
    ...(client.mode === 'demo'
      ? [
          {
            id: 'agent',
            label: 'Act as an agent',
            content: (
              <AgentConsole
                agents={client.agents}
                people={snap.people}
                onSend={(id, input) => client.agentSend(id, input).finally(() => void refresh())}
                onInbox={(id) => client.agentInbox(id)}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <main className="cb-app">
      <header className="cb-header cb-spread cb-row">
        <span className="cb-row">
          <Mark />
          <h1>{appName}</h1>
        </span>
        <label className="cb-row">
          <span className="cb-muted">Acting as</span>
          <select
            className="cb-input"
            value={human}
            onChange={(e) => {
              const switched = client.setHuman(e.target.value);
              if (!switched.ok) {
                setError(switched.error);
                return;
              }
              setHuman(e.target.value);
              void refresh();
            }}
          >
            {snap.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <p className="cb-muted">
        {client.mode === 'demo' ? 'Simulated, nothing left this browser' : 'Local server'}
      </p>
      <ActivityStrip
        items={[
          {
            id: human,
            name: names[human] ?? human,
            kind: 'human',
            doing: pending > 0 ? `${pending} to approve` : 'idle',
          },
          ...(client.mode === 'demo'
            ? client.agents
                .filter((a) => a.principalId === human)
                .map((a) => ({
                  id: a.id,
                  name: `${a.name} (scripted demo agent)`,
                  kind: 'agent' as const,
                  doing: 'waiting',
                }))
            : []),
        ]}
      />
      {client.mode === 'demo' ? (
        <DemoStepper
          steps={STEPS}
          index={step}
          onNext={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
          onBack={() => setStep((s) => Math.max(s - 1, 0))}
          onReset={() => setStep(0)}
        />
      ) : null}
      <Tabs tabs={tabs} />
    </main>
  );
}
