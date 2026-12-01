// GG-35, GG-36, GG-39, GG-41, GG-42. Rubric board left, submission gate right; tabs at 360 px.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { err, type CrossbonesError, type LedgerEvent, type Result } from '@crossbones/core';
import type { Workspace } from '@crossbones/adapters/browser';
import {
  attachArrowKeys,
  ActivityFeed,
  AppFrame,
  toActivity,
  type NavItem,
  AgentConsole,
  DemoStepper,
  ErrorLine,
  StoryRecap,
  TryToGetPastIt,
  flashCard,
  LedgerTimeline,
  PersonPicker,
  ProofProvider,
  ProofSwitch,
  StoryHintProvider,
  Tabs,
  staleApprovalChanges,
  useRecordMode,
  type ChainView,
  type GateStatusView,
  type WorkspaceClient,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
import {
  COMMENT_ROW_ID,
  LEADER_ID,
  QUORUM_K,
  SUBMIT_ACTION_ID,
  appConfig,
  appName,
  labels,
  rubric,
  tryActions,
  tryAttempts,
} from '../app.config';
import { RECAP_LINES, STORY } from '../demo/story';
import { nextFridayDeadline } from './countdown';
import { deriveGate, evidenceBlockers } from './gate-view';
import { MemberLanes } from './screens/MemberLanes';
import { RubricBoard } from './screens/RubricBoard';
import { LockIcon, SubmissionGatePanel, approvalsLine } from './screens/SubmissionGatePanel';
import { commentParts } from './meta-view';
import { buildSubmission, commentOf, submissionRows, syncSubmission } from './submission';
import { AGENT_REWRITES } from '../demo/seed';
import type { StepStore } from './demo-client';
import { useWide } from './useWide';

export interface DemoHooks {
  workspace: Workspace;
  stepStore: StepStore;
  /** Resets the ledger. With `replayTo`, runs that many story steps again (Back). */
  onReset: (replayTo?: number) => Promise<void>;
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
  const recordMode = useRecordMode();
  // GG-50: without a fixed deadline, the next Friday 23:59 in the viewer's local time.
  const [relativeDeadline] = useState(() => nextFridayDeadline(now ?? Date.now()));
  const deadline = fixedDeadline ?? relativeDeadline;
  const [snap, setSnap] = useState<WorkspaceSnapshot | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [chain, setChain] = useState<ChainView | null>(null);
  const [status, setStatus] = useState<GateStatusView | undefined>(undefined);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [rejection, setRejection] = useState<CrossbonesError | null>(null);
  /** GG-63. An agent's refused approval, kept with the person it belongs to. */
  const [refusal, setRefusal] = useState<{ personId: string; error: CrossbonesError } | null>(null);
  const [busy, setBusy] = useState(false);
  const [human, setHuman] = useState(client.humanId);
  const [step, setStep] = useState(demo?.stepStore.get() ?? 0);
  /** UIL-13. The tab shown below 900 px, and the card a step asks to highlight. */
  const [tab, setTab] = useState('board');
  // VIS-11: a section link marks its section as selected.
  useEffect(() => {
    const onHash = () => {
      const id = window.location.hash.replace(/^#gg-/, '');
      if (['board', 'gate', 'ledger'].includes(id)) setTab(id);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [focus, setFocus] = useState<{ key: string; n: number } | null>(null);
  /** UIL-19. The card the last step changed; it carries "Press Next to continue" until the next step. */
  const [hintKey, setHintKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focus || !rootRef.current) return;
    if (flashCard(rootRef.current, focus.key)) setFocus(null);
  }, [focus, tab, wide, snap]);

  // VIS-10: in record mode the arrow keys run Next and Back.
  useEffect(
    () =>
      attachArrowKeys(
        recordMode,
        () => void next(),
        () => void reset(Math.max(step - 1, 0))
      ),
    // Re-attach when the data the handlers read changes, so they never act on the first, empty render.
    [recordMode, step, snap, busy]
  );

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
  const requesterAgent = client.agents.find((a) => a.principalId === action?.requesterId);
  const rewrites =
    requesterAgent && status ? (status.metaRewrites[`${requesterAgent.id}|action`] ?? 0) : 0;
  const decision = action
    ? snap.overrides.find(
        (o) => o.ruleId.startsWith('META-') && o.contentHash === action.contentHash
      )?.reason
    : undefined;
  const receiptId = receiptOf(events);
  // GG-85: what changed since each approval, from the ledger.
  const changes = action ? staleApprovalChanges(events, snap.approvals, action) : [];
  const wordsChanged = Object.fromEntries(changes.map((c) => [c.approverId, c.words]));
  const previousText = changes[0]?.before;
  const previousComment = previousText !== undefined ? commentOf(previousText) : undefined;
  /** GG-86. Names for the ledger: people and their AIs. */
  const ledgerNames: Record<string, string> = {
    ...names,
    ...Object.fromEntries(Object.entries(names).map(([id, n]) => [`${id}-agent`, `${n}'s AI`])),
  };

  const showRejection = (r: Result<unknown>): void => {
    setRejection(r.ok ? null : r.error.ruleId.startsWith('CLAIM') ? r.error : null);
  };
  const commentBlocked =
    action !== undefined &&
    decision === undefined &&
    commentParts(commentOf(action.content), appConfig.metaLanguagePhrases).some((p) => p.flaggedBy);
  const blockedRows = commentBlocked ? [COMMENT_ROW_ID] : [];

  const board = (
    <RubricBoard
      rubric={rubric}
      handoffs={snap.handoffs}
      names={names}
      comment={
        action
          ? { rowId: COMMENT_ROW_ID, text: commentOf(action.content), hash: action.contentHash }
          : null
      }
      metaPhrases={appConfig.metaLanguagePhrases}
      rewrites={rewrites}
      decision={decision}
      receiptId={receiptId}
      previousComment={previousComment}
      events={events}
      rejection={rejection}
      onRewrite={
        client.mode === 'demo' && requesterAgent && action
          ? () =>
              act(() =>
                // GG-78: the scripted agent sends a different rewrite each time.
                client.agentPropose(requesterAgent.id, {
                  actionType: action.actionType,
                  content: buildSubmission(
                    AGENT_REWRITES[Math.min(rewrites, AGENT_REWRITES.length - 1)] ?? '',
                    submissionRows(snap.handoffs)
                  ),
                })
              )
          : undefined
      }
      onAddEvidence={(id, url) =>
        act(async () => {
          const added = await client.addEvidence(id, { type: 'link', url });
          if (!added.ok) return added;
          // GG-74: the evidence is part of the submission version, so the text follows it.
          const now = await client.snapshot();
          if (now.ok) {
            await syncSubmission(now.value, SUBMIT_ACTION_ID, (content) =>
              client.reviseAction(SUBMIT_ACTION_ID, content)
            );
          }
          return added;
        })
      }
      onDecide={(reason) =>
        act(() => client.override('META-01', action?.contentHash ?? '', reason))
      }
      onEditComment={(text) =>
        act(() =>
          client.reviseAction(
            SUBMIT_ACTION_ID,
            buildSubmission(text, submissionRows(snap.handoffs))
          )
        )
      }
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
      quorumK={QUORUM_K}
      refusal={refusal}
      wordsChanged={wordsChanged}
      {...(now !== undefined ? { now } : {})}
      receiptId={receiptId}
      readOnly={snap.readOnly ? { message: snap.chain.message } : null}
      humanId={human}
      onApprove={() => act(() => client.approve(SUBMIT_ACTION_ID, action?.contentHash ?? ''))}
      onSubmit={() => act(() => client.execute(SUBMIT_ACTION_ID))}
      onUpdateVersion={() =>
        act(async () => {
          // GG-83: a human revises the action to the current comment and evidence.
          const now = await client.snapshot();
          if (!now.ok) return now;
          return syncSubmission(now.value, SUBMIT_ACTION_ID, (content) =>
            client.reviseAction(SUBMIT_ACTION_ID, content)
          );
        })
      }
    />
  );

  const ledger = (
    <LedgerTimeline
      events={events}
      names={ledgerNames}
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
        demoControls={
          action ? (
            <div className="cb-row">
              <button
                type="button"
                className="cb-btn"
                disabled={snap.readOnly || status?.status === 'executed' || busy}
                onClick={() => void tryAgentApprove()}
              >
                Try to approve as an agent
              </button>
              <span className="cb-muted">Shows that an AI agent cannot approve.</span>
            </div>
          ) : null
        }
      />
    ) : null;

  /** GG-63. The console's agent tries to approve for the person acting. */
  async function tryAgentApprove(): Promise<void> {
    if (!demo || !action) return;
    const r = await act(() =>
      demo.workspace.approve(
        { id: `${human}-agent`, type: 'agent', principalId: human },
        { subjectId: action.id, subjectHash: action.contentHash }
      )
    );
    setRefusal(r.ok ? null : { personId: human, error: r.error });
  }

  async function next(): Promise<void> {
    if (!demo || busy) return;
    const s = STORY[step];
    if (!s) return;
    setBusy(true);
    try {
      const r = await s.run(demo.workspace);
      setError(
        r.ok || r.error.ruleId.startsWith('CLAIM') || r.error.ruleId === 'APPR-04' ? null : r.error
      );
      showRejection(r);
      // The refusal belongs to the person whose agent tried: "theo-agent" -> theo.
      const who = s.actor.endsWith('-agent') ? s.actor.replace(/-agent$/, '') : '';
      setRefusal(
        !r.ok && r.error.ruleId === 'APPR-04' && who ? { personId: who, error: r.error } : null
      );
      const n = Math.min(step + 1, STORY.length);
      setStep(n);
      demo.stepStore.set(n);
      // GG-80: a human acted, so the viewer becomes that person.
      if (s.viewer && client.setHuman(s.viewer).ok) setHuman(s.viewer);
      await refresh();
      // UIL-13: scroll to the card that changed; below 900 px open the tab that holds it.
      if (s.focus) {
        setTab(s.focus);
        setFocus({ key: s.focus, n: n });
      }
      // UIL-19: the changed card says what to do, until the story ends.
      setHintKey(s.focus && n < STORY.length ? s.focus : null);
    } finally {
      setBusy(false);
    }
  }

  async function reset(replayTo?: number): Promise<void> {
    if (!demo || busy) return;
    setBusy(true);
    try {
      demo.stepStore.set(replayTo ?? 0);
      setHintKey(null);
      await demo.onReset(replayTo);
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { id: 'board', label: 'Rubric board', content: board },
    { id: 'gate', label: 'Submission gate', content: gate },
    { id: 'ledger', label: 'Ledger', content: ledger },
    ...(console_ ? [{ id: 'agent', label: 'Act as an agent', content: console_ }] : []),
  ];

  // VIS-11: section links with counts, selected by the link that was followed.
  const navItems: NavItem[] = wide
    ? [
        {
          id: 'board',
          label: 'Rubric board',
          count: rows.length,
          href: '#gg-board',
          selected: tab === 'board',
        },
        { id: 'gate', label: 'Submission gate', href: '#gg-gate', selected: tab === 'gate' },
        {
          id: 'ledger',
          label: 'Ledger',
          count: events.length,
          href: '#gg-ledger',
          selected: tab === 'ledger',
        },
      ]
    : [];
  const lanes = (
    <MemberLanes
      people={snap.people}
      rubric={rubric}
      handoffs={snap.handoffs}
      agentOf={client.agents.map((a) => a.principalId)}
      scripted={client.agents.some((a) => a.scripted)}
      blockedRows={blockedRows}
    />
  );
  const activity = (
    <section aria-label="Activity" className="cb-rail-section">
      <h2>Activity</h2>
      <ActivityFeed
        items={toActivity(
          events,
          names,
          Object.fromEntries([
            ...snap.handoffs.map((h) => [h.id, h.summary]),
            ...snap.actions.map((a) => [a.id, 'the submission']),
          ])
        )}
        now={Date.now()}
      />
    </section>
  );

  return (
    <ProofProvider>
      <StoryHintProvider current={recordMode ? null : hintKey}>
        <div className="cb-app gg-app" ref={rootRef}>
          <AppFrame
            appName={appName}
            personName={names[human] ?? human}
            navItems={navItems}
            topBarEnd={
              <>
                <PersonPicker
                  people={snap.people}
                  value={human}
                  onChange={(id) => {
                    const switched = client.setHuman(id);
                    if (!switched.ok) {
                      setError(switched.error);
                      return;
                    }
                    setHuman(id);
                    void refresh();
                  }}
                />
                {!recordMode && <ProofSwitch />}
                {demo ? <span className="cb-demo-label">Scripted demo</span> : null}
              </>
            }
            demoBar={
              demo && !recordMode ? (
                <>
                  <DemoStepper
                    steps={STORY.map((s) => ({ id: s.id, title: s.title, caption: s.caption }))}
                    index={step}
                    busy={busy}
                    badge=""
                    onNext={() => void next()}
                    onBack={() => void reset(Math.max(step - 1, 0))}
                    onReset={() => void reset()}
                  />
                  {client.dryRun ? (
                    <TryToGetPastIt
                      agents={client.agents.map((a) => ({
                        id: a.id,
                        name: `${names[a.principalId] ?? a.principalId}'s AI`,
                        scripted: a.scripted,
                      }))}
                      people={snap.people}
                      actions={tryActions}
                      attempts={tryAttempts}
                      onTry={(id, input) =>
                        client.dryRun?.(id, input) ??
                        Promise.resolve(err('AUTH-05', 'No dry run here'))
                      }
                    />
                  ) : null}
                </>
              ) : undefined
            }
            rightRail={
              wide ? (
                <>
                  <div id="gg-gate" className="cb-rail-section">
                    {gate}
                  </div>
                  {activity}
                </>
              ) : (
                activity
              )
            }
          >
            <p className="cb-muted gg-subtitle" data-testid="subtitle">
              {labels.subtitle}
            </p>
            {demo && step >= STORY.length ? (
              <StoryRecap
                lines={RECAP_LINES}
                otherApp={{
                  label: 'Open Duo Relay',
                  url: import.meta.env.VITE_OTHER_APP_URL as string | undefined,
                }}
              />
            ) : null}
            {wide ? lanes : null}
            {!wide && status ? (
              <GateBar view={deriveGate(status, evidenceBlockers(rows), snap.people)} />
            ) : null}
            {error ? <ErrorLine error={error} /> : null}
            {wide ? (
              <>
                <div id="gg-board" className="cb-main-section">
                  {board}
                </div>
                <section id="gg-ledger" aria-label="Ledger" className="cb-main-section">
                  {ledger}
                </section>
                {console_}
              </>
            ) : (
              <Tabs tabs={tabs} active={tab} onChange={setTab} />
            )}
            {/* GG-51: below 900 px the gate and the flagged sentence come first; the students follow. */}
            {wide ? null : lanes}
          </AppFrame>
        </div>
      </StoryHintProvider>
    </ProofProvider>
  );
}

const BAR_WORD = { open: 'Open', closed: 'Closed', submitted: 'Submitted' } as const;

/** GG-51, GG-60. At tab width the gate state stays in view above the tabs. */
function GateBar({ view }: { view: ReturnType<typeof deriveGate> }) {
  return (
    <p className="gg-gatebar" aria-live="polite" data-state={view.state}>
      <LockIcon state={view.state} size={20} />
      <strong>{BAR_WORD[view.state]}</strong>
      <span className="cb-muted">{approvalsLine(view.count, QUORUM_K, view.quorumMet)}</span>
    </p>
  );
}
