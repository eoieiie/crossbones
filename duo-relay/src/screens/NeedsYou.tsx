// DUO-15 to DUO-18, DUO-41 to DUO-43, DUO-54. The approval queue for the viewer: what they can act on,
// then what waits for someone else.
import {
  allowedApprovers,
  isApproverAllowed,
  policyForAction,
  type ActionIntent,
  type Approval,
  type AppConfig,
  type CrossbonesError,
  type LedgerEvent,
} from '@crossbones/core';
import {
  ApprovalBox,
  FingerprintChip,
  InlineDiff,
  RuleBadge,
  StoryHint,
  actionLabel,
  approvedContent,
  changedWords,
  displayText,
  formatDateTime,
  recipientOfText,
  wordsChangedText,
} from '@crossbones/ui';
import { appConfig } from '../../app.config';
import { GuardBadge } from '../GuardBadge';
import { Receipt } from '../Receipt';

export interface NeedsYouProps {
  viewer: string;
  names: Record<string, string>;
  actions: ActionIntent[];
  approvals: Approval[];
  events: LedgerEvent[];
  error: CrossbonesError | null;
  config?: AppConfig;
  onApprove: (action: ActionIntent) => void;
  onReject: (action: ActionIntent) => void;
  onRun: (action: ActionIntent) => void;
  /** DUO-50. The action the last demo step changed. */
  selectedActionId?: string | null | undefined;
}

/** Actions a human rejected: core records them as blocked with GATE-06. */
function rejectedIds(events: LedgerEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const e of events) {
    const p = (e.payload ?? {}) as { actionId?: string; ruleId?: string };
    if (e.type === 'ActionBlocked' && p.ruleId === 'GATE-06' && p.actionId) ids.add(p.actionId);
  }
  return ids;
}

function receiptOf(events: LedgerEvent[], actionId: string): string | undefined {
  for (const e of [...events].reverse()) {
    const p = (e.payload ?? {}) as { actionId?: string; evidence?: { receiptId?: string } };
    if (e.type === 'ActionExecuted' && p.actionId === actionId) return p.evidence?.receiptId;
  }
  return undefined;
}

export function NeedsYou(props: NeedsYouProps) {
  const { viewer, names, actions, approvals, events, error, onApprove, onReject, onRun } = props;
  const config = props.config ?? appConfig;
  const name = (id: string): string => names[id] ?? id;
  /** "mina-agent" reads "Mina's AI". */
  const who = (id: string): string =>
    id.endsWith('-agent') ? `${name(id.replace(/-agent$/, ''))}'s AI` : name(id);
  const owner = config.people[0]?.id ?? '';
  const rejected = rejectedIds(events);
  const open = actions.filter((a) => a.status !== 'executed' && !rejected.has(a.id));
  const done = actions.filter((a) => a.status === 'executed');

  /** Everything the card needs, computed once per action. */
  const view = (a: ActionIntent) => {
    const policy = policyForAction(config.actions, a.actionType);
    const mine = approvals.filter((p) => p.subjectId === a.id);
    const latest = mine.at(-1);
    const stale = latest !== undefined && (latest.stale || latest.subjectHash !== a.contentHash);
    const valid = mine.filter((p) => !p.stale && p.subjectHash === a.contentHash);
    const allowed = policy
      ? config.people.filter((p) =>
          isApproverAllowed(policy, p.id, a.requesterId, owner, config.people)
        )
      : [];
    const required = allowed.length > 0 ? allowed.map((p) => p.name).join(' and ') : 'no policy';
    const canDecide =
      policy !== undefined &&
      isApproverAllowed(policy, viewer, a.requesterId, owner, config.people);
    const approvedNow =
      policy !== undefined &&
      allowedApprovers(policy, valid, a.requesterId, owner, config.people, a.contentHash).length >
        0;
    const approved = approvedNow ? valid.at(-1) : undefined;
    const viewerApproved = valid.some((p) => p.approverId === viewer);
    const canApprove = canDecide && !viewerApproved;
    const canRun = approved !== undefined && !stale && canDecide;
    // DUO-54: a card is for the viewer only when one of its buttons can be used.
    const forViewer = canRun || (canApprove && !(approved && !stale));
    const staleBy = latest ? name(latest.approverId) : required;
    // DUO-69: what changed since the approved version.
    const before = stale && latest ? approvedContent(events, a.id, latest.subjectHash) : undefined;
    return {
      a,
      stale,
      approved,
      required,
      canRun,
      canApprove,
      forViewer,
      staleBy,
      latest,
      before,
    };
  };

  const cards = open.map(view);
  const mineCards = cards.filter((c) => c.forViewer);
  const waiting = cards.filter((c) => !c.forViewer);
  const title = (a: ActionIntent): string => actionLabel(a.actionType, recipientOfText(a.content));

  /** DUO-69. The text, with the change inline when an approved version differs. */
  const body = (a: ActionIntent, before: string | undefined) => (
    <pre className="cb-body" data-testid="action-text">
      {before !== undefined && before !== a.content ? (
        <InlineDiff before={before} after={a.content} />
      ) : (
        displayText(a.content)
      )}
    </pre>
  );
  const changed = (a: ActionIntent, before: string | undefined): string =>
    before !== undefined && before !== a.content
      ? ` · ${wordsChangedText(changedWords(before, a.content))}`
      : '';

  const header = (a: ActionIntent) => (
    <div className="cb-row cb-spread">
      <h3 title={a.actionType}>{title(a)}</h3>
      <FingerprintChip kind="version" fingerprint={a.contentHash.slice(0, 8)} />
    </div>
  );

  return (
    <div>
      {error ? <GuardBadge error={error} /> : null}
      {/* VIS-05: no empty-state sentence before anything exists; the link count shows 0. */}
      {mineCards.length === 0 && waiting.length > 0 ? (
        <p className="cb-muted">Nothing needs you right now.</p>
      ) : null}
      {mineCards.map(({ a, stale, approved, required, canRun, staleBy, before }) => (
        <article
          key={a.id}
          className={`duo-approval${stale ? ' cb-stale' : ''}${a.id === props.selectedActionId ? ' duo-card-open' : ''}`}
          aria-label={`Approval ${title(a)}`}
          data-focus-key={`action:${a.id}`}
        >
          {/* VIS-19: the shared approval box: text, the rule line and two equal buttons. */}
          <ApprovalBox
            title={title(a)}
            titleHint={a.actionType}
            status={<FingerprintChip kind="version" fingerprint={a.contentHash.slice(0, 8)} />}
            checks={[]}
            primary={
              canRun
                ? { label: 'Run simulated send', onClick: () => onRun(a) }
                : { label: stale ? 'Approve again' : 'Approve', onClick: () => onApprove(a) }
            }
            secondary={canRun ? undefined : { label: 'Reject', onClick: () => onReject(a) }}
          >
            <StoryHint focusKey={`action:${a.id}`} />
            <p className="cb-muted">
              To: {recipientOfText(a.content) ?? 'not stated'} · Asked for by {who(a.requesterId)}
              {a.proposedBy && a.proposedBy !== a.requesterId
                ? ` · Drafted by ${who(a.proposedBy)}`
                : ''}{' '}
              · {required} approves
            </p>
            {/* VIS-19: the approval state sits above the text, so it shows without scrolling. */}
            {stale ? (
              <p className="duo-stale" data-testid="stale-state">
                <RuleBadge
                  ruleId="APPR-08"
                  label={`Changed after ${staleBy} approved. Needs a new approval`}
                  title="Content changed after approval"
                />
                {changed(a, before)}
              </p>
            ) : approved ? (
              <p data-testid="approved-state">
                Approved by {name(approved.approverId)} · {formatDateTime(approved.timestamp)}
                <FingerprintChip
                  kind="approved"
                  lead=" · "
                  fingerprint={approved.subjectHash.slice(0, 8)}
                />
              </p>
            ) : null}
            {body(a, before)}
          </ApprovalBox>
        </article>
      ))}
      {waiting.length > 0 ? (
        <section aria-label="Waiting on others" className="duo-waiting">
          <h3>Waiting on {[...new Set(waiting.map((c) => c.required))].join(' and ')}</h3>
          {waiting.map(({ a, stale, approved, required, staleBy, before }) => (
            <article
              key={a.id}
              className="cb-card"
              aria-label={`Waiting ${title(a)}`}
              data-focus-key={`action:${a.id}`}
            >
              {header(a)}
              <StoryHint focusKey={`action:${a.id}`} />
              <p className="cb-muted">
                To: {recipientOfText(a.content) ?? 'not stated'} · Asked for by {who(a.requesterId)}
                {a.proposedBy && a.proposedBy !== a.requesterId
                  ? ` · Drafted by ${who(a.proposedBy)}`
                  : ''}
              </p>
              {body(a, before)}
              {stale ? (
                <p className="duo-stale-quiet" data-testid="stale-state">
                  <RuleBadge
                    ruleId="APPR-08"
                    label={`Changed after ${staleBy} approved. Needs a new approval`}
                    title="Content changed after approval"
                    tone="info"
                  />
                  {changed(a, before)}
                </p>
              ) : approved ? (
                <p data-testid="approved-state">
                  Approved by {name(approved.approverId)} · {formatDateTime(approved.timestamp)}
                  <FingerprintChip
                    kind="approved"
                    lead=" · "
                    fingerprint={approved.subjectHash.slice(0, 8)}
                  />
                </p>
              ) : null}
              {!stale && !approved ? (
                <p className="cb-muted" data-testid="waiting-state">
                  Waiting for {required}
                </p>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
      {done.length > 0 ? (
        <section aria-label="Done" className="duo-done">
          <h3>Done</h3>
          {done.map((a) => {
            const receipt = receiptOf(events, a.id);
            return (
              <div
                key={a.id}
                className="cb-card"
                aria-label={`Executed ${title(a)}`}
                data-focus-key={`action:${a.id}`}
              >
                <p>{title(a)} was sent (simulated)</p>
                <StoryHint focusKey={`action:${a.id}`} />
                {receipt ? <Receipt receiptId={receipt} /> : null}
              </div>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
