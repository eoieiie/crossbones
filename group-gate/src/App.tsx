// GG-35, GG-36, GG-39, GG-41, GG-42. Rubric board left, submission gate right; tabs at 360 px.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { err, type CrossbonesError, type LedgerEvent, type Result } from '@crossbones/core';
import type { Workspace } from '@crossbones/adapters/browser';
import {
  AgentConsole,
  DemoStepper,
  ErrorLine,
  LedgerTimeline,
  Tabs,
  type ChainView,
  type GateStatusView,
  type WorkspaceClient,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
import {
  COMMENT_ROW_ID,
  LEADER_ID,
  SUBMIT_ACTION_ID,
  appConfig,
  appName,
  rubric,
} from '../app.config';
import { STORY } from '../demo/story';
import { nextFridayDeadline } from './countdown';
import { deriveGate, evidenceBlockers } from './gate-view';
import { Mark } from './Mark';
import { MemberLanes } from './screens/MemberLanes';
import { RubricBoard } from './screens/RubricBoard';
import { LockIcon, SubmissionGatePanel } from './screens/SubmissionGatePanel';
import type { StepStore } from './demo-client';
import { useWide } from './useWide';

export interface DemoHooks {
  workspace: Workspace;
  stepStore: StepStore;
  onReset: () => Promise<void>;
}

export interface AppProps {
  client: WorkspaceClient;
  /** Demo mode only: the stepper and the story. */
  demo?: DemoHooks;
  deadline?: string;
  now?: number;
}

function receiptOf(events: LedgerEvent[]): string | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e?.type !== 'ActionExecuted') continue;
    const p = e.payload as { actionId?: string; evidence?: { receiptId?: string } };
    if (p.actionId === SUBMIT_ACTION_ID) return p.evidence?.receiptId;
  }
  return undefined;
}

export const SAVE_FAILED = "Couldn't save. Try again.";

export function App({ client, demo, deadline: fixedDeadline, now }: AppProps) {
  const wide = useWide();
  // GG-50: without a fixed deadline, the next Friday 23:59 in the viewer's local time.
  const [relativeDeadline] = useState(() => nextFridayDeadline(now ?? Date.now()));
  const deadline = fixedDeadline ?? relativeDeadline;
  const [snap, setSnap] = useState<WorkspaceSnapshot | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [chain, setChain] = useState<ChainView | null>(null);
  const [status, setStatus] = useState<GateStatusView | undefined>(undefined);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [rejection, setRejection] = useState<CrossbonesError | null>(null);
  const [human, setHuman] = useState(client.humanId);
  const [step, setStep] = useState(demo?.stepStore.get() ?? 0);

  const refresh = useCallback(async () => {
    const [s, l, g] = await Promise.all([
      client.snapshot(),
      client.ledger(),
      client.gateStatus(SUBMIT_ACTION_ID),
    ]);
    if (s.ok) setSnap(s.value);
    else setError(s.error);
    if (l.ok) setEvents(l.value);
    setStatus(g.ok ? g.value : undefined);
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const act = useCallback(
    async <T,>(run: () => Promise<Result<T>>): Promise<Result<T>> => {
      let r: Result<T>;
      try {
        r = await run();
      } catch {
        // GG-59: a storage failure changes nothing. The workspace appends to its in-memory
        // ledger only after the write succeeded, so a refresh shows the unchanged state.
        r = err('STOR-05', SAVE_FAILED);
      }
      setError(null);
      await refresh();
      return r;
    },
    [refresh]
  );

  const names = useMemo(
    () => Object.fromEntries((snap?.people ?? []).map((p) => [p.id, p.name])),
    [snap]
  );

  if (!snap)
    return (
      <main className="cb-app" role="status">
        {error ? <ErrorLine error={error} /> : 'Loading'}
      </main>
    );

  const action = snap.actions.find((a) => a.id === SUBMIT_ACTION_ID);
  const rows = rubric.map((r) => ({
    id: r.id,
    label: r.label,
    evidenceCount: snap.handoffs.find((h) => h.id === r.id)?.evidence.length ?? 0,
  }));
  const dev = client.agents.find((a) => a.principalId === action?.requesterId);
  const rewrites = dev && status ? (status.metaRewrites[`${dev.id}|action`] ?? 0) : 0;
  const decision = action
    ? snap.overrides.find(
        (o) => o.ruleId.startsWith('META-') && o.contentHash === action.contentHash
      )?.reason
    : undefined;
  const receiptId = receiptOf(events);

  const showRejection = (r: Result<unknown>): void => {
    setRejection(r.ok ? null : r.error.ruleId.startsWith('CLAIM') ? r.error : null);
  };

  const board = (
    <RubricBoard
      rubric={rubric}
      handoffs={snap.handoffs}
      names={names}
      comment={
        action ? { rowId: COMMENT_ROW_ID, text: action.content, hash: action.contentHash } : null
      }
      metaPhrases={appConfig.metaLanguagePhrases}
      rewrites={rewrites}
      decision={decision}
      receiptId={receiptId}
      rejection={rejection}
      onRewrite={
        dev && action
          ? () =>
              act(() =>
                client.agentPropose(dev.id, {
                  actionType: action.actionType,
                  content: action.content,
                })
              )
          : undefined
      }
      onAddEvidence={(id, url) => act(() => client.addEvidence(id, { type: 'link', url }))}
      onDecide={(reason) =>
        act(() => client.override('META-01', action?.contentHash ?? '', reason))
      }
      onEditComment={(text) => act(() => client.reviseAction(SUBMIT_ACTION_ID, text))}
    />
  );

  const gate = (
    <SubmissionGatePanel
      people={snap.people}
      leaderId={LEADER_ID}
      action={action}
      status={status}
      extraBlockers={evidenceBlockers(rows)}
      deadline={deadline}
      {...(now !== undefined ? { now } : {})}
      receiptId={receiptId}
      readOnly={snap.readOnly ? { message: snap.chain.message } : null}
      humanId={human}
      onApprove={() => act(() => client.approve(SUBMIT_ACTION_ID, action?.contentHash ?? ''))}
      onSubmit={() => act(() => client.execute(SUBMIT_ACTION_ID))}
      onAgentApprove={
        demo && action
          ? () =>
              act(() =>
                demo.workspace.approve(
                  { id: `${human}-agent`, type: 'agent', principalId: human },
                  { subjectId: action.id, subjectHash: action.contentHash }
                )
              )
          : undefined
      }
    />
  );

  const ledger = (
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
  );

  const console_ =
    client.mode === 'demo' ? (
      <AgentConsole
        agents={client.agents}
        people={snap.people}
        onSend={async (id, input) => {
          const r = await client.agentSend(id, input);
          showRejection(r);
          await refresh();
          return r;
        }}
        onInbox={(id) => client.agentInbox(id)}
      />
    ) : null;

  async function next(): Promise<void> {
    if (!demo) return;
    const s = STORY[step];
    if (!s) return;
    const r = await s.run(demo.workspace);
    setError(r.ok || r.error.ruleId.startsWith('CLAIM') ? null : r.error);
    showRejection(r);
    const n = Math.min(step + 1, STORY.length);
    setStep(n);
    demo.stepStore.set(n);
    await refresh();
  }

  async function reset(): Promise<void> {
    if (!demo) return;
    demo.stepStore.set(0);
    await demo.onReset();
  }

  const tabs = [
    { id: 'board', label: 'Rubric board', content: board },
    { id: 'gate', label: 'Submission gate', content: gate },
    { id: 'ledger', label: 'Ledger', content: ledger },
    ...(console_ ? [{ id: 'agent', label: 'Act as an agent', content: console_ }] : []),
  ];

  return (
    <main className="cb-app gg-app">
      <header className="gg-top">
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
      <MemberLanes
        people={snap.people}
        rubric={rubric}
        handoffs={snap.handoffs}
        agentOf={client.agents.map((a) => a.principalId)}
        scripted={client.agents.some((a) => a.scripted)}
      />
      {!wide && status ? (
        <GateBar view={deriveGate(status, evidenceBlockers(rows), snap.people)} />
      ) : null}
      {error ? <ErrorLine error={error} /> : null}
      {demo ? (
        <DemoStepper
          steps={[
            ...STORY.map((s) => ({ id: s.id, title: s.title })),
            { id: 'end', title: 'Story finished' },
          ]}
          index={step}
          onNext={() => void next()}
          onBack={() => {
            const n = Math.max(step - 1, 0);
            setStep(n);
            demo.stepStore.set(n);
          }}
          onReset={() => void reset()}
        />
      ) : null}
      {wide ? (
        <>
          <div className="gg-cols">
            {board}
            {gate}
          </div>
          <div className="gg-cols gg-below">
            <section aria-label="Ledger">{ledger}</section>
            {console_}
          </div>
        </>
      ) : (
        <Tabs tabs={tabs} />
      )}
    </main>
  );
}

const BAR_WORD = { open: 'Open', closed: 'Closed', submitted: 'Submitted' } as const;

/** GG-51, GG-60. At tab width the gate state stays in view above the tabs. */
function GateBar({ view }: { view: ReturnType<typeof deriveGate> }) {
  return (
    <p className="gg-gatebar" aria-live="polite" data-state={view.state}>
      <LockIcon open={view.state !== 'closed'} size={20} />
      <strong>Gate {BAR_WORD[view.state]}</strong>
      <span className="cb-muted">
        {view.count} of {view.total} approved
      </span>
    </p>
  );
}
