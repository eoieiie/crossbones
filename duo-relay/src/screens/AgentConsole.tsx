// DUO-25, DUO-44, DUO-45. Demo mode only: type as an agent and see which guards answer. Core rejections show with
// rule ID and fix hint. There is deliberately no approve control here (APPR-04).
import { useState } from 'react';
import type { CrossbonesError, Handoff, Result } from '@crossbones/core';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { GuardBadge } from '../GuardBadge';
import { labels } from '../../app.config';

export interface AgentConsoleProps {
  client: BrowserWorkspaceClient;
  handoffs: Handoff[];
  people: Array<{ id: string; name: string }>;
  actionTypes: string[];
  onChange: () => void;
  /** Called with true when the browser could not store a change (DUO-46). */
  onSaveFailed: (failed: boolean) => void;
}

type EvidenceType = 'link' | 'file' | 'test_result' | 'connector_receipt';

export function AgentConsole({
  client,
  handoffs,
  people,
  actionTypes,
  onChange,
  onSaveFailed,
}: AgentConsoleProps) {
  const [agentId, setAgentId] = useState(client.agents[0]?.id ?? '');
  const agent = client.agents.find((a) => a.id === agentId);
  const principal = agent?.principalId ?? '';
  const inbox = handoffs.filter((h) => h.toPrincipal === principal);
  const others = people.filter((p) => p.id !== principal);

  const [to, setTo] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [handoffId, setHandoffId] = useState('');
  const [fingerprint, setFingerprint] = useState('');
  const [evType, setEvType] = useState<EvidenceType>('link');
  const [ev, setEv] = useState({
    url: '',
    fileName: '',
    fileHash: '',
    command: '',
    exitCode: '0',
    receiptId: '',
  });
  const [actionType, setActionType] = useState(actionTypes[0] ?? '');
  const [content, setContent] = useState('');
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [message, setMessage] = useState('');
  const [text, setText] = useState('');

  const canSend = body.trim().length > 0;
  const target = to || others[0]?.id || '';
  const current = handoffId || inbox[0]?.id || '';

  async function run<T>(
    op: (
      ws: BrowserWorkspaceClient['workspace'],
      who: NonNullable<ReturnType<typeof identity>>
    ) => Promise<Result<T>>,
    ok: (v: T) => string
  ): Promise<void> {
    const who = identity();
    if (!who) return;
    let r: Result<T>;
    try {
      r = await op(client.workspace, who);
    } catch {
      onSaveFailed(true);
      setMessage('');
      setError(null);
      onChange();
      return;
    }
    onSaveFailed(false);
    if (r.ok) {
      setError(null);
      setMessage(ok(r.value));
    } else {
      setMessage('');
      setError(r.error);
    }
    onChange();
  }

  function identity() {
    const r = client.agentIdentity(agentId);
    return r.ok ? r.value : null;
  }

  async function read(): Promise<void> {
    const who = identity();
    if (!who) return;
    const parts: string[] = [];
    for (let n = 1, total = 1; n <= total; n++) {
      const r = await client.workspace.readHandoff(who, current, n);
      if (!r.ok) {
        setError(r.error);
        setText('');
        return;
      }
      total = r.value.totalParts;
      parts.push(r.value.text);
    }
    setError(null);
    setText(parts.join('\n\n'));
  }

  function evidenceInput(): Record<string, unknown> {
    const base: Record<string, unknown> = { type: evType };
    if (evType === 'link') base.url = ev.url;
    if (evType === 'file') Object.assign(base, { fileName: ev.fileName, fileHash: ev.fileHash });
    if (evType === 'test_result')
      Object.assign(base, { command: ev.command, exitCode: Number(ev.exitCode) });
    if (evType === 'connector_receipt') base.receiptId = ev.receiptId;
    return base;
  }

  return (
    <section className="cb-card" aria-label={labels.actAsAgent}>
      <h2>{labels.actAsAgent}</h2>
      <div className="cb-row">
        <label className="cb-row">
          <span>Agent</span>
          <select className="cb-input" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            {client.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <span className="cb-chip duo-plain">{labels.scriptedAgent}</span>
      </div>

      <fieldset>
        <legend>Send a handoff</legend>
        <label className="cb-row">
          <span>To</span>
          <select className="cb-input" value={target} onChange={(e) => setTo(e.target.value)}>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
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
        <button
          type="button"
          className="cb-btn cb-btn-primary"
          disabled={!canSend}
          aria-describedby={canSend ? undefined : 'send-reason'}
          onClick={() =>
            void run(
              (ws, who) => ws.sendHandoff(who, { to: target, summary, body }),
              () => 'Handoff sent as New'
            )
          }
        >
          Send handoff
        </button>
        {canSend ? null : (
          <p id="send-reason" className="duo-reason">
            Write a message first. An empty message cannot be sent.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>Handoffs addressed to this agent</legend>
        <label className="cb-row">
          <span>Handoff</span>
          <select
            className="cb-input"
            value={current}
            onChange={(e) => setHandoffId(e.target.value)}
          >
            {inbox.map((h) => (
              <option key={h.id} value={h.id}>
                {h.summary} ({h.state})
              </option>
            ))}
          </select>
        </label>
        <div className="cb-row">
          <button type="button" className="cb-btn" onClick={() => void read()}>
            Read handoff
          </button>
          <label className="cb-row">
            <span>Fingerprint</span>
            <input
              className="cb-input"
              value={fingerprint}
              maxLength={8}
              onChange={(e) => setFingerprint(e.target.value.trim())}
              style={{ width: '9ch' }}
            />
          </label>
          <button
            type="button"
            className="cb-btn"
            onClick={() =>
              void run(
                (ws, who) => ws.acceptHandoff(who, current, fingerprint),
                (h) => `Handoff is ${h.state}`
              )
            }
          >
            Accept
          </button>
        </div>
        {text ? (
          <pre className="cb-body" data-testid="agent-read">
            {text}
          </pre>
        ) : null}
        <div className="cb-row">
          <label className="cb-row">
            <span>Evidence type</span>
            <select
              className="cb-input"
              value={evType}
              onChange={(e) => setEvType(e.target.value as EvidenceType)}
            >
              <option value="link">link</option>
              <option value="file">file</option>
              <option value="test_result">test_result</option>
              <option value="connector_receipt">connector_receipt</option>
            </select>
          </label>
          {evType === 'link' ? (
            <label className="cb-row">
              <span>URL</span>
              <input
                className="cb-input"
                value={ev.url}
                onChange={(e) => setEv({ ...ev, url: e.target.value })}
              />
            </label>
          ) : null}
          {evType === 'file' ? (
            <>
              <label className="cb-row">
                <span>File name</span>
                <input
                  className="cb-input"
                  value={ev.fileName}
                  onChange={(e) => setEv({ ...ev, fileName: e.target.value })}
                />
              </label>
              <label className="cb-row">
                <span>SHA-256</span>
                <input
                  className="cb-input"
                  value={ev.fileHash}
                  onChange={(e) => setEv({ ...ev, fileHash: e.target.value })}
                />
              </label>
            </>
          ) : null}
          {evType === 'test_result' ? (
            <>
              <label className="cb-row">
                <span>Command</span>
                <input
                  className="cb-input"
                  value={ev.command}
                  onChange={(e) => setEv({ ...ev, command: e.target.value })}
                />
              </label>
              <label className="cb-row">
                <span>Exit code</span>
                <input
                  className="cb-input"
                  value={ev.exitCode}
                  onChange={(e) => setEv({ ...ev, exitCode: e.target.value })}
                  style={{ width: '6ch' }}
                />
              </label>
            </>
          ) : null}
          {evType === 'connector_receipt' ? (
            <label className="cb-row">
              <span>Receipt ID</span>
              <input
                className="cb-input"
                value={ev.receiptId}
                onChange={(e) => setEv({ ...ev, receiptId: e.target.value })}
              />
            </label>
          ) : null}
          <button
            type="button"
            className="cb-btn"
            onClick={() =>
              void run(
                (ws, who) => ws.addEvidence(who, current, evidenceInput()),
                () => 'Evidence added'
              )
            }
          >
            Add evidence
          </button>
        </div>
        <button
          type="button"
          className="cb-btn"
          onClick={() =>
            void run(
              (ws, who) => ws.completeHandoff(who, current),
              (h) => `Handoff is ${h.state}`
            )
          }
        >
          Complete handoff
        </button>
      </fieldset>

      <fieldset>
        <legend>Propose an action</legend>
        <label className="cb-row">
          <span>Action</span>
          <select
            className="cb-input"
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
          >
            {actionTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Content</span>
          <textarea
            className="cb-input"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="cb-btn"
          onClick={() =>
            void run(
              (ws, who) => ws.proposeAction(who, { actionType, content }),
              () => 'Action proposed, waiting for a human'
            )
          }
        >
          Propose action
        </button>
      </fieldset>

      {error ? <GuardBadge error={error} /> : null}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
