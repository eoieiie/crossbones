// DUO-10 to DUO-13, DUO-19, DUO-23, DUO-36, DUO-40, DUO-43, DUO-46. Top bar, three panels (tabs below 900 px) and the stepper.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  err,
  type ActionIntent,
  type CrossbonesError,
  type LedgerEvent,
  type Result,
} from '@crossbones/core';
import {
  attachArrowKeys,
  BrowserWorkspaceClient,
  ActivityFeed,
  AppFrame,
  DemoStepper,
  LedgerTimeline,
  PersonPicker,
  ProofProvider,
  StoryHintProvider,
  StoryRecap,
  TryToGetPastIt,
  flashCard,
  useProof,
  ProofSwitch,
  Tabs,
  openedHandoffIds,
  toActivity,
  actionLabel,
  recipientOfText,
  useRecordMode,
  type ChainView,
  type NavItem,
  type WorkspaceClient,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
import { appConfig, appName, labels, tryActions, tryAgentOrder, tryAttempts } from '../app.config';
import { DRAFTS } from '../demo/seed';
import { RECAP_LINES, STORY } from '../demo/story';
import { GuardBadge } from './GuardBadge';
import { memoryStepStore, type StepStore } from './demo-client';
import { AgentConsole } from './screens/AgentConsole';
import { StepResult, type StepRecord } from './screens/StepResult';
import { DraftsPanel } from './screens/DraftsPanel';
import { NeedsYou } from './screens/NeedsYou';
import { Thread, type BlockedCard } from './screens/Thread';
import { SAVE_FAILED_RULE, SAVE_FAILED_TEXT } from './save-failed';
import { useWide } from './useWide';

export interface AppProps {
  client: WorkspaceClient;
  stepStore?: StepStore;
  /** Restores the seeded workspace (DUO-23). The caller reopens the client. With `replayTo`, it
   * then runs that many story steps again, which is how Back works. */
  onReset?: (replayTo?: number) => Promise<void>;
}

export function App({ client, stepStore, onReset }: AppProps) {
  const store = useMemo(() => stepStore ?? memoryStepStore(), [stepStore]);
  const wide = useWide();
  const recordMode = useRecordMode();
  const [snap, setSnap] = useState<WorkspaceSnapshot | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [viewer, setViewer] = useState(client.humanId);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedAction, setSelectedAction] = useState<string | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(() => store.get());
  const [lastStep, setLastStep] = useState<StepRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const inFlight = useRef(new Set<string>());
  const [chain, setChain] = useState<ChainView | null>(null);
  /** UIL-13. The tab shown below 900 px and the card a step asks to highlight. */
  const [tab, setTab] = useState('drafts');
  /** VIS-11. On wide screens the highlighted section link is the one the viewer followed. */
  const [navSel, setNavSel] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  /** UIL-19. The card the last step changed; it carries "Press Next to continue" until the next step. */
  const [hintKey, setHintKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focus || !rootRef.current) return;
    if (flashCard(rootRef.current, focus)) setFocus(null);
  }, [focus, tab, wide, snap, events, viewer]);

  // VIS-10: in record mode the arrow keys run Next and Back.
  useEffect(
    () =>
      attachArrowKeys(
        recordMode,
        () => void next(),
        () => void restart(Math.max(stepIndex - 1, 0))
      ),
    // Re-attach when the data the handlers read changes, so they never act on the first, empty render.
    [recordMode, stepIndex, snap, busy]
  );

  // VIS-11: a section link marks its section as selected.
  useEffect(() => {
    const onHash = () => {
      const id = window.location.hash.replace(/^#duo-/, '');
      if (['drafts', 'thread', 'needs', 'rules'].includes(id)) {
        setTab(id);
        setNavSel(id);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const refresh = useCallback(async () => {
    const [s, l] = await Promise.all([client.snapshot(), client.ledger()]);
    if (s.ok) setSnap(s.value);
    else setError(s.error);
    if (l.ok) setEvents(l.value);
    // DUO-64: the chain check shown with the ledger.
    const v = await client.verify();
    if (v.ok) setChain(v.value);
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Runs a write. A storage failure shows one message and leaves the ledger as it was. */
  const guarded = useCallback(async <T,>(run: () => Promise<Result<T>>): Promise<Result<T>> => {
    try {
      const r = await run();
      setSaveFailed(false);
      return r;
    } catch {
      setSaveFailed(true);
      return err(SAVE_FAILED_RULE, SAVE_FAILED_TEXT);
    }
  }, []);

  const act = useCallback(
    async (key: string, run: () => Promise<Result<unknown>>) => {
      // APPR-05: a second click while the first is running must not record a second decision.
      if (inFlight.current.has(key)) return;
      inFlight.current.add(key);
      try {
        const r = await guarded(run);
        setError(r.ok || r.error.ruleId === SAVE_FAILED_RULE ? null : r.error);
        await refresh();
      } finally {
        inFlight.current.delete(key);
      }
    },
    [refresh, guarded]
  );

  const names = useMemo(
    () => Object.fromEntries((snap?.people ?? []).map((p) => [p.id, p.name])),
    [snap]
  );
  const createdBy = useMemo(() => {
    const out: Record<string, string> = {};
    for (const e of events) {
      const id = (e.payload as { id?: unknown } | null)?.id;
      if (e.type === 'HandoffCreated' && typeof id === 'string') out[id] = e.actorId;
    }
    return out;
  }, [events]);

  if (!snap) {
    return (
      <p className="cb-app" role="status">
        {error ? <GuardBadge error={error} /> : 'Loading'}
      </p>
    );
  }

  const demo = client instanceof BrowserWorkspaceClient ? client : null;
  const readOnly = snap.readOnly;
  const opened = openedHandoffIds(events);
  const blockedCards: BlockedCard[] = (lastStep?.hits ?? []).flatMap((hit) =>
    hit.attempt ? [{ hit, attempt: hit.attempt }] : []
  );

  /** E: Back and Reset start from the seed. Back then runs the first steps again. */
  async function restart(replayTo = 0): Promise<void> {
    if (!demo) return;
    setBusy(true);
    try {
      store.set(replayTo);
      await onReset?.(replayTo);
      setStepIndex(replayTo);
      setLastStep(null);
      setHintKey(null);
      setSelected(null);
      setSelectedAction(null);
      setError(null);
    } finally {
      setBusy(false);
    }
  }

  async function next(): Promise<void> {
    if (!demo || busy) return;
    setBusy(true);
    try {
      const step = STORY[stepIndex];
      if (!step) return;
      try {
        const outcome = await step.run(demo.workspace);
        store.set(stepIndex + 1);
        setStepIndex(stepIndex + 1);
        setLastStep({ stepId: step.id, hits: outcome.hits });
        // DUO-50: show what the step changed.
        setSelected(outcome.select?.handoffId ?? null);
        setSelectedAction(outcome.select?.actionId ?? null);
        setError(null);
        // DUO-63: a human acts, so the viewer becomes that person.
        if (step.viewer && client.setHuman(step.viewer).ok) setViewer(step.viewer);
        // UIL-13: scroll to the card that changed and open the tab that holds it.
        const target = outcome.select?.actionId
          ? { key: `action:${outcome.select.actionId}`, tab: 'needs' }
          : outcome.select?.handoffId
            ? { key: `handoff:${outcome.select.handoffId}`, tab: 'thread' }
            : null;
        if (target) {
          setTab(target.tab);
          setFocus(target.key);
        }
        setHintKey(target && stepIndex + 1 < STORY.length ? target.key : null);
      } catch (e) {
        setError({ ruleId: 'DEMO-02', message: e instanceof Error ? e.message : String(e) });
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function switchViewer(id: string): void {
    const switched = client.setHuman(id);
    if (!switched.ok) {
      setError(switched.error);
      return;
    }
    setViewer(id);
    setSelected(null);
    setSelectedAction(null);
    void refresh();
  }

  /** Names for the ledger: people and their agents. */
  const ledgerNames: Record<string, string> = {
    ...names,
    ...Object.fromEntries(Object.entries(names).map(([id, n]) => [`${id}-agent`, `${n}'s agent`])),
  };
  const messagesTitle = labels.panels.messages(names[viewer] ?? viewer);
  const mine = snap.handoffs.filter((h) => h.fromPrincipal === viewer || h.toPrincipal === viewer);

  const drafts = (
    <DraftsPanel
      viewer={viewer}
      names={names}
      drafts={DRAFTS}
      handoffs={snap.handoffs}
      withheld={snap.withheld}
      disclosureRules={snap.disclosureRules}
      opened={opened}
      sendDraftId={demo && stepIndex === 0 ? DRAFTS[0]?.id : undefined}
      onSend={() => void next()}
      onDontSend={async (recipient, phrase) => {
        const r = await guarded(() => client.dontSend(recipient, phrase));
        await refresh();
        return r;
      }}
    />
  );
  const thread = (
    <Thread
      viewer={viewer}
      opened={opened}
      blocked={blockedCards}
      handoffs={mine}
      names={names}
      createdBy={createdBy}
      events={events}
      selectedId={selected}
      onSelect={setSelected}
    />
  );
  const needs = (
    <NeedsYou
      viewer={viewer}
      names={names}
      actions={snap.actions}
      approvals={snap.approvals}
      events={events}
      error={error}
      selectedActionId={selectedAction}
      onApprove={(a: ActionIntent) =>
        void act(`approve:${a.id}`, () => client.approve(a.id, a.contentHash))
      }
      onReject={(a: ActionIntent) => void act(`reject:${a.id}`, () => client.reject(a.id))}
      onRun={(a: ActionIntent) => void act(`run:${a.id}`, () => client.execute(a.id))}
    />
  );

  const viewerName = names[viewer] ?? viewer;
  // VIS-11: counts for the section links.
  const ruleCount = snap.disclosureRules
    .filter((r) => r.owner === viewer)
    .reduce((n, r) => n + r.rules.length, 0);
  // The Approvals link counts what still waits for an approval; an approved email waiting to be sent is not one.
  const pendingApprovals = snap.actions.filter((a) => a.status === 'pending').length;
  // VIS-05: a section with nothing in it is not shown; its link still shows the count.
  const hasMessages = DRAFTS.some((d) => d.owner === viewer) || ruleCount > 0;
  const hasThread = mine.length > 0 || blockedCards.length > 0;
  const hasNeeds = snap.actions.length > 0;
  // VIS-12: activity lines name the handoff or action they are about.
  const objects: Record<string, string> = Object.fromEntries([
    ...snap.handoffs.map((h) => [h.id, h.summary]),
    ...snap.actions.map((a) => [a.id, actionLabel(a.actionType, recipientOfText(a.content))]),
  ]);
  const navItems: NavItem[] = wide
    ? [
        {
          id: 'drafts',
          label: 'Messages',
          count: DRAFTS.filter((d) => d.owner === viewer).length,
          href: '#duo-drafts',
          selected: navSel === 'drafts',
        },
        {
          id: 'thread',
          label: 'Thread',
          count: mine.length,
          href: '#duo-thread',
          selected: navSel === 'thread',
        },
        {
          id: 'needs',
          label: 'Approvals',
          count: pendingApprovals,
          href: '#duo-needs',
          selected: navSel === 'needs',
        },
        {
          id: 'rules',
          label: 'Rules',
          count: ruleCount,
          href: '#duo-rules',
          selected: navSel === 'rules',
        },
      ]
    : [];
  const activity = (
    <section aria-label="Activity" className="cb-rail-section">
      <h2>Activity</h2>
      <ActivityFeed items={toActivity(events, names, objects)} now={Date.now()} />
    </section>
  );

  return (
    <ProofProvider>
      <StoryHintProvider current={recordMode ? null : hintKey}>
        <div className="cb-app duo-app" ref={rootRef}>
          <AppFrame
            appName={appName}
            personName={viewerName}
            navItems={navItems}
            topBarEnd={
              <>
                <PersonPicker
                  people={snap.people}
                  value={viewer}
                  label={labels.viewerSwitch}
                  onChange={switchViewer}
                />
                {!recordMode && <ProofSwitch />}
                {demo && !recordMode ? (
                  <button
                    type="button"
                    className="cb-btn"
                    aria-expanded={consoleOpen}
                    onClick={() => setConsoleOpen((o) => !o)}
                  >
                    {labels.actAsAgent}
                  </button>
                ) : null}
                {demo ? <span className="cb-demo-label">Scripted demo</span> : null}
              </>
            }
            demoBar={
              demo && !recordMode ? (
                <>
                  <DemoStepper
                    steps={STORY.map((s) => ({
                      id: s.id,
                      title: s.label,
                      caption: s.caption,
                      actor: s.actor,
                    }))}
                    index={stepIndex}
                    busy={busy || readOnly}
                    badge=""
                    onNext={() => void next()}
                    onBack={() => void restart(Math.max(stepIndex - 1, 0))}
                    onReset={() => void restart(0)}
                  >
                    <StepResult last={lastStep} />
                  </DemoStepper>
                  <TryToGetPastIt
                    agents={[...demo.agents]
                      .sort(
                        (a, b) =>
                          tryAgentOrder.indexOf(a.principalId) -
                          tryAgentOrder.indexOf(b.principalId)
                      )
                      .map((a) => ({
                        id: a.id,
                        name: `${names[a.principalId] ?? a.principalId}'s AI`,
                        scripted: a.scripted,
                      }))}
                    people={snap.people}
                    actions={tryActions}
                    attempts={tryAttempts}
                    onTry={(id, input) => demo.dryRun(id, input)}
                  />
                </>
              ) : undefined
            }
            rightRail={
              wide ? (
                <>
                  {hasNeeds ? (
                    <section
                      id="duo-needs"
                      aria-label={labels.panels.needs}
                      className="cb-rail-section"
                    >
                      <h2>{labels.panels.needs}</h2>
                      {needs}
                    </section>
                  ) : null}
                  {activity}
                </>
              ) : (
                activity
              )
            }
          >
            <p className="cb-muted duo-subtitle" data-testid="subtitle">
              {labels.subtitle}
            </p>
            {demo && stepIndex >= STORY.length ? (
              <StoryRecap
                lines={RECAP_LINES}
                otherApp={{
                  label: 'Open Group Gate',
                  url: import.meta.env.VITE_OTHER_APP_URL as string | undefined,
                }}
              />
            ) : null}
            {saveFailed ? (
              <p role="alert" aria-live="polite" className="duo-guard" data-testid="save-failed">
                {SAVE_FAILED_TEXT}
              </p>
            ) : null}
            {readOnly ? (
              <p role="alert" aria-live="polite" className="duo-guard">
                <strong>Read-only:</strong> {snap.chain.message}
              </p>
            ) : null}

            {wide ? (
              <>
                {hasMessages ? (
                  <section id="duo-drafts" aria-label={messagesTitle} className="cb-main-section">
                    <h2>{messagesTitle}</h2>
                    {drafts}
                  </section>
                ) : null}
                {hasThread ? (
                  <section
                    id="duo-thread"
                    aria-label={labels.panels.thread}
                    className="cb-main-section"
                  >
                    <h2>{labels.panels.thread}</h2>
                    {thread}
                  </section>
                ) : null}
              </>
            ) : (
              <Tabs
                active={tab === 'rules' ? 'drafts' : tab}
                onChange={setTab}
                tabs={[
                  { id: 'drafts', label: messagesTitle, content: drafts },
                  { id: 'thread', label: labels.panels.thread, content: thread },
                  { id: 'needs', label: labels.panels.needs, content: needs },
                ]}
              />
            )}

            <ProofLedger
              events={events}
              names={ledgerNames}
              chain={chain}
              onVerify={() =>
                void client.verify().then((v) => {
                  if (v.ok) setChain(v.value);
                })
              }
            />

            {demo && consoleOpen ? (
              <AgentConsole
                client={demo}
                handoffs={snap.handoffs}
                people={snap.people}
                actionTypes={Object.keys(appConfig.actions)}
                onChange={() => void refresh()}
                onSaveFailed={setSaveFailed}
              />
            ) : null}
          </AppFrame>
        </div>
      </StoryHintProvider>
    </ProofProvider>
  );
}

/** DUO-64. The shared ledger timeline, shown only while "Show proof" is on. */
function ProofLedger(props: {
  events: LedgerEvent[];
  names: Record<string, string>;
  chain: ChainView | null;
  onVerify: () => void;
}) {
  return useProof() ? <LedgerTimeline {...props} /> : null;
}
