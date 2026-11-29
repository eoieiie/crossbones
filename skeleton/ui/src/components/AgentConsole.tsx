import { useState, type ReactNode } from 'react';
import type { CrossbonesError, Result } from '@crossbones/core';
import { ErrorLine } from './ErrorLine';

export interface ConsoleAgent {
  id: string;
  name: string;
  scripted: boolean;
}

export interface ConsolePerson {
  id: string;
  name: string;
}

/** People an agent can write to: everyone except the person it works for. */
export function recipientsFor(
  agent: { id: string } | undefined,
  people: ConsolePerson[]
): ConsolePerson[] {
  return people.filter((p) => p.id !== agent?.id.replace(/-agent$/, ''));
}

export interface AgentConsoleProps {
  agents: ConsoleAgent[];
  people: ConsolePerson[];
  onSend: (
    agentId: string,
    input: { to: string; summary: string; body: string }
  ) => Promise<Result<unknown>>;
  onInbox: (agentId: string) => Promise<Result<unknown[]>>;
  /** Demo-only controls, for example "Try to approve as an agent". Rendered under the form. */
  demoControls?: ReactNode;
}

/** Lets a visitor act as an agent to see which guards fire. Calls back; never fetches. */
export function AgentConsole({ agents, people, onSend, onInbox, demoControls }: AgentConsoleProps) {
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const agent = agents.find((a) => a.id === agentId);
  const [to, setTo] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [message, setMessage] = useState('');

  if (agents.length === 0) return <p className="cb-muted">No agents in this mode.</p>;
  const recipients = recipientsFor(agent, people);
  const target = to || recipients[0]?.id || '';

  async function run(r: Promise<Result<unknown>>, ok: (v: unknown) => string) {
    const res = await r;
    if (res.ok) {
      setError(null);
      setMessage(ok(res.value));
    } else {
      setMessage('');
      setError(res.error);
    }
  }

  return (
    <section className="cb-card" aria-label="Act as an agent">
      <h2>Act as an agent</h2>
      <div className="cb-row">
        <label className="cb-row">
          <span>Agent</span>
          <select className="cb-input" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        {agent?.scripted ? <span className="cb-chip">scripted demo agent</span> : null}
      </div>
      <div className="cb-row">
        <label className="cb-row">
          <span>To</span>
          <select className="cb-input" value={target} onChange={(e) => setTo(e.target.value)}>
            {recipients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <span>Summary</span>
        <input
          className="cb-input"
          style={{ width: '100%' }}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </label>
      <label>
        <span>Body</span>
        <textarea className="cb-input" value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <div className="cb-row">
        <button
          type="button"
          className="cb-btn cb-btn-primary"
          onClick={() =>
            void run(onSend(agentId, { to: target, summary, body }), () => 'Handoff sent as New')
          }
        >
          Send handoff
        </button>
        <button
          type="button"
          className="cb-btn"
          onClick={() => void run(onInbox(agentId), (v) => `${(v as unknown[]).length} in inbox`)}
        >
          Check inbox
        </button>
      </div>
      {error ? <ErrorLine error={error} /> : null}
      {demoControls}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
