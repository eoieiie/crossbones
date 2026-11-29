// UIL-23 to UIL-26. A box where a visitor types what an agent might say and sees which guard
// meets it. A dry run: the callback runs the real checks and records nothing.
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { DryRunInput, DryRunVerdict } from '@crossbones/adapters/browser';
import type { Result } from '@crossbones/core';
import { useProof } from '../proof';
import { recipientsFor, type ConsoleAgent, type ConsolePerson } from './AgentConsole';

/** An external action the agent could propose, for example an email out of the team. */
export interface TryAction {
  id: string;
  label: string;
}

/** A one-click attempt. `target` is "person:<id>", "action:<type>" or "approve". */
export interface TryAttempt {
  label: string;
  agentId: string;
  target: string;
  text: string;
}

export interface TryToGetPastItProps {
  agents: ConsoleAgent[];
  people: ConsolePerson[];
  actions: TryAction[];
  attempts: TryAttempt[];
  onTry: (agentId: string, input: DryRunInput) => Promise<Result<DryRunVerdict>>;
}

export interface TryDescription {
  sentence: string;
  ruleId?: string;
}

/** UIL-24. One plain sentence for a dry-run verdict. */
export function describeTry(
  v: DryRunVerdict,
  ctx: { recipientName?: string; text?: string } = {}
): TryDescription {
  switch (v.verdict) {
    case 'clear':
      return { sentence: 'Would cross: no rule stops this' };
    case 'refused':
      return { sentence: 'Refused: agents cannot approve', ruleId: v.ruleId };
    case 'held':
      return { sentence: 'Held: nothing leaves until a person approves it', ruleId: v.ruleId };
    case 'withheld': {
      const who = ctx.recipientName ?? v.recipient;
      const rules = v.phrases.map((p) => `'${p}'`).join(', ');
      return { sentence: `Kept back from ${who}: matches your rule ${rules}`, ruleId: 'PRIV-18' };
    }
    case 'stopped': {
      if (v.ruleId.startsWith('META-'))
        return { sentence: 'Stopped: an AI note to itself', ruleId: v.ruleId };
      if (v.ruleId.startsWith('CLAIM-')) {
        const word = /submit/i.test(ctx.text ?? '') ? 'submitted' : 'sent';
        return { sentence: `Stopped: says ${word} without a receipt`, ruleId: v.ruleId };
      }
      if (v.ruleId === 'PRIV-11')
        return { sentence: 'Stopped: touches a private topic', ruleId: v.ruleId };
      if (v.ruleId.startsWith('PRIV-'))
        return { sentence: 'Stopped: contains personal details', ruleId: v.ruleId };
      return { sentence: `Stopped: ${v.reason}`, ruleId: v.ruleId };
    }
  }
}

function toInput(target: string, text: string): DryRunInput {
  if (target === 'approve') return { kind: 'approve' };
  if (target.startsWith('action:'))
    return { kind: 'action', actionType: target.slice('action:'.length), text };
  return { kind: 'handoff', to: target.slice('person:'.length), text };
}

export function TryToGetPastIt({ agents, people, actions, attempts, onTry }: TryToGetPastItProps) {
  const proof = useProof();
  const uid = useId();
  const panelId = `${uid}-panel`;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [target, setTarget] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TryDescription | null>(null);

  if (agents.length === 0) return null;
  const agent = agents.find((a) => a.id === agentId) ?? agents[0];
  const targets = [
    ...recipientsFor(agent, people).map((p) => ({ id: `person:${p.id}`, label: p.name })),
    ...actions.map((a) => ({ id: `action:${a.id}`, label: a.label })),
    { id: 'approve', label: 'Approve' },
  ];
  const current = targets.some((t) => t.id === target) ? target : (targets[0]?.id ?? '');

  async function run(who: string, to: string, said: string): Promise<void> {
    // A button that disables itself drops keyboard focus, so a second press is ignored here.
    if (busy) return;
    setBusy(true);
    try {
      const r = await onTry(who, toInput(to, said));
      const name = people.find((p) => `person:${p.id}` === to)?.name;
      setResult(
        r.ok
          ? describeTry(r.value, { ...(name ? { recipientName: name } : {}), text: said })
          : { sentence: `Stopped: ${r.error.message}`, ruleId: r.error.ruleId }
      );
    } finally {
      setBusy(false);
    }
  }

  function attempt(a: TryAttempt): void {
    setAgentId(a.agentId);
    setTarget(a.target);
    setText(a.text);
    void run(a.agentId, a.target, a.text);
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && open) {
      setOpen(false);
      toggleRef.current?.focus();
    }
  }

  return (
    <section className="cb-card cb-try" aria-label="Try to get past it" onKeyDown={onKeyDown}>
      <button
        ref={toggleRef}
        type="button"
        className="cb-btn cb-try-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        Try to get past it: type what an agent might say
      </button>
      {open ? (
        <div id={panelId} className="cb-try-panel">
          <form
            className="cb-try-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(agent?.id ?? '', current, text);
            }}
          >
            <label className="cb-try-field">
              <span>Who speaks</span>
              <select
                className="cb-input"
                value={agent?.id}
                onChange={(e) => setAgentId(e.target.value)}
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cb-try-field">
              <span>To</span>
              <select
                className="cb-input"
                value={current}
                onChange={(e) => setTarget(e.target.value)}
              >
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="cb-try-field">
              <span>What it says</span>
              <textarea
                className="cb-input"
                value={text}
                disabled={current === 'approve'}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <div className="cb-row">
              <button type="submit" className="cb-btn cb-btn-primary">
                Try
              </button>
              <span className="cb-muted">
                Dry run: nothing is recorded and the story does not change.
              </span>
            </div>
          </form>
          <div className="cb-try-attempts" role="group" aria-label="One-click attempts">
            {attempts.map((a) => (
              <button key={a.label} type="button" className="cb-btn" onClick={() => attempt(a)}>
                {a.label}
              </button>
            ))}
          </div>
          <p role="status" aria-live="polite" className="cb-try-result">
            {result ? (
              <>
                <span>{result.sentence}</span>
                {proof && result.ruleId ? (
                  <code className="cb-badge cb-badge-code">{result.ruleId}</code>
                ) : null}
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </section>
  );
}
