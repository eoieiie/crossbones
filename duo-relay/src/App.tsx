// DUO-10 to DUO-13, DUO-19, DUO-23. Top bar, three panels (tabs below 900 px) and the stepper.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ActionIntent, CrossbonesError, LedgerEvent, Result } from '@crossbones/core';
import {
  BrowserWorkspaceClient,
  Tabs,
  type WorkspaceClient,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
import { appConfig, appName, labels } from '../app.config';
import { DRAFTS } from '../demo/seed';
import { STORY } from '../demo/story';
import { Mark } from './Mark';
import { GuardBadge } from './GuardBadge';
import { memoryStepStore, type StepStore } from './demo-client';
import { AgentConsole } from './screens/AgentConsole';
import { DemoStepper, type StepRecord } from './screens/DemoStepper';
import { DraftsPanel } from './screens/DraftsPanel';
import { NeedsYou } from './screens/NeedsYou';
import { Thread } from './screens/Thread';
import { useWide } from './useWide';

export interface AppProps {
  client: WorkspaceClient;
  stepStore?: StepStore;
  /** Restores the seeded workspace (DUO-23). The caller reopens the client. */
  onReset?: () => Promise<void>;
}

export function App({ client, stepStore, onReset }: AppProps) {
  const store = useMemo(() => stepStore ?? memoryStepStore(), [stepStore]);
  const wide = useWide();
  const [snap, setSnap] = useState<WorkspaceSnapshot | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [viewer, setViewer] = useState(client.humanId);
  const [selected, setSelected] = useState<string | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(() => store.get());
  const [lastStep, setLastStep] = useState<StepRecord | null>(null);
  const [busy, setBusy] = useState(false);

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
  const finished = stepIndex >= STORY.length;
  const readOnly = snap.readOnly;

  async function next(): Promise<void> {
    if (!demo) return;
    setBusy(true);
    try {
      if (finished) {
        store.set(0);
        await onReset?.();
        setStepIndex(0);
        setLastStep(null);
        setSelected(null);
        setError(null);
        return;
      }
      const step = STORY[stepIndex];
      if (!step) return;
      try {
        const outcome = await step.run(demo.workspace);
        store.set(stepIndex + 1);
        setStepIndex(stepIndex + 1);
        setLastStep({ stepId: step.id, note: outcome.note, hits: outcome.hits });
        setError(null);
      } catch (e) {
        setError({ ruleId: 'DEMO-02', message: e instanceof Error ? e.message : String(e) });
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function switchViewer(id: string): void {
    client.setHuman(id);
    setViewer(id);
    setSelected(null);
    void refresh();
  }

  const mine = snap.handoffs.filter((h) => h.fromPrincipal === viewer || h.toPrincipal === viewer);

  const drafts = (
    <DraftsPanel
      viewer={viewer}
      names={names}
      drafts={DRAFTS}
      handoffs={snap.handoffs}
      withheld={snap.withheld}
      disclosureRules={snap.disclosureRules}
      onDontSend={async (recipient, phrase) => {
        const r = await client.dontSend(recipient, phrase);
        await refresh();
        return r;
      }}
    />
  );
  const thread = (
    <Thread
      handoffs={mine}
      names={names}
      createdBy={createdBy}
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
      onApprove={(a: ActionIntent) => void act(() => client.approve(a.id, a.contentHash))}
      onReject={(a: ActionIntent) => void act(() => client.reject(a.id))}
      onRun={(a: ActionIntent) => void act(() => client.execute(a.id))}
    />
  );

  return (
    <main className="cb-app">
      <header className="duo-topbar">
        <span className="cb-row">
          <Mark />
          <h1>{appName}</h1>
        </span>
        <div className="duo-switch" role="group" aria-label={labels.viewerSwitch}>
          {snap.people.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={viewer === p.id}
              onClick={() => switchViewer(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <span className="duo-spacer" />
        {demo ? (
          <>
            <button
              type="button"
              className="cb-btn cb-btn-primary"
              disabled={busy || readOnly}
              onClick={() => void next()}
            >
              {finished ? labels.resetDemo : labels.nextStep}
            </button>
            <button
              type="button"
              className="cb-btn"
              aria-expanded={consoleOpen}
              onClick={() => setConsoleOpen((o) => !o)}
            >
              {labels.actAsAgent}
            </button>
          </>
        ) : null}
      </header>
      {readOnly ? (
        <p role="alert" className="duo-guard">
          <strong>Read-only:</strong> {snap.chain.message}
        </p>
      ) : null}

      {wide ? (
        <div className="duo-panels">
          <section aria-label={labels.panels.drafts}>
            <h2>{labels.panels.drafts}</h2>
            {drafts}
          </section>
          <section aria-label={labels.panels.thread}>
            <h2>{labels.panels.thread}</h2>
            {thread}
          </section>
          <section aria-label={labels.panels.needs}>
            <h2>{labels.panels.needs}</h2>
            {needs}
          </section>
        </div>
      ) : (
        <Tabs
          tabs={[
            { id: 'drafts', label: labels.panels.drafts, content: drafts },
            { id: 'thread', label: labels.panels.thread, content: thread },
            { id: 'needs', label: labels.panels.needs, content: needs },
          ]}
        />
      )}

      {demo ? (
        <>
          <DemoStepper index={stepIndex} last={lastStep} />
          {consoleOpen ? (
            <AgentConsole
              client={demo}
              handoffs={snap.handoffs}
              people={snap.people}
              actionTypes={Object.keys(appConfig.actions)}
              onChange={() => void refresh()}
            />
          ) : null}
        </>
      ) : null}
    </main>
  );
}
