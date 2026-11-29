// UIL-01 to UIL-06. One label map for both apps: plain words first, the code second.
import type { HandoffState } from '@crossbones/core';

/** UIL-01. Short human label per rule ID. An exact ID wins over its family. */
const RULE_EXACT: Record<string, string> = {
  'EVID-01': 'Needs a link or file',
  'EVID-02': 'Not a valid link or file',
  'EVID-04': 'Evidence has no time',
  'EVID-07': 'Connector receipt',
  'EVID-08': 'Receipt has no ID',
  'EVID-10': 'The test did not pass',
  'EVID-11': 'Receipt belongs to another handoff',
  'APPR-03': 'Not allowed to approve',
  'APPR-04': 'AI agents cannot approve',
  'APPR-08': 'Changed after approval. Needs a new approval',
  'GATE-25': 'Evidence changed after approval',
  'GATE-05': "Submitted once. It can't be sent twice.",
  'GATE-06': 'Rejected by a person',
  'GATE-19': 'Rejected text, not sent',
  'LEDG-06': 'Read-only: the record was altered',
  'LEDG-08': 'Record altered. Read-only',
  'HAND-06': 'Not allowed in this state',
  'HAND-12': 'Only your own actions can be undone',
  'PRIV-01': 'Phone number hidden',
  'PRIV-02': 'ID number hidden',
  'PRIV-03': 'Card number hidden',
  'PRIV-06': 'Bank account hidden',
  'PRIV-13': 'Email address hidden',
  'STOR-01': "Couldn't save",
  'STOR-05': "Couldn't save",
};

const RULE_FAMILY: Record<string, string> = {
  META: 'AI note left in the text',
  CLAIM: "Blocked a false 'sent'",
  EVID: 'Evidence check',
  PRIV: 'Private information',
  APPR: 'Approval check',
  GATE: 'Blocked until approved',
  LEDG: 'Record check',
  HAND: 'Handoff check',
  TEXT: 'Read the full text first',
  POLICY: 'Approval policy',
  STOR: "Couldn't save",
};

export interface LabelContext {
  /** The person a PRIV rule held something back from. */
  recipient?: string;
}

/** UIL-01. A short plain label for a rule ID, or the ID itself when none is known. */
export function ruleLabel(ruleId: string, ctx: LabelContext = {}): string {
  if (/^PRIV-(18|19|20)$/.test(ruleId) && ctx.recipient) return `Not sent to ${ctx.recipient}`;
  if (/^PRIV-(18|19|20)$/.test(ruleId)) return 'Held back from the recipient';
  const exact = RULE_EXACT[ruleId];
  if (exact) return exact;
  const family = /^([A-Z]+)-/.exec(ruleId)?.[1] ?? '';
  return RULE_FAMILY[family] ?? ruleId;
}

/** UIL-02. A person-facing name for an action type. */
const ACTION_NAMES: Record<string, string> = {
  send_email: 'Email',
  email_professor: 'Email to the professor',
  submit_to_lms: 'Submission to the LMS',
  publish_post: 'Public post',
  pay_invoice: 'Invoice payment',
};

/** UIL-02. "send_email" with a recipient reads "Email to Dana (Northwind)". */
export function actionLabel(actionType: string, recipient?: string): string {
  if (actionType === 'send_email' && recipient) return `Email to ${recipient}`;
  return ACTION_NAMES[actionType] ?? actionType.replace(/_/g, ' ');
}

/** UIL-02. The recipient is the "To:" line of an email-like action text. */
export function recipientOfText(content: string): string | undefined {
  return /^To:\s*(.+)$/im.exec(content)?.[1]?.trim();
}

export interface StatusInput {
  state: HandoffState;
  /** Person id of the viewer. */
  viewerId: string;
  fromId: string;
  toId: string;
  /** Display names by person id. */
  names: Record<string, string>;
  /** The recipient's AI has read at least one part of the text. */
  opened?: boolean;
}

/** UIL-03. One status vocabulary: the recipient's state, with a perspective word for the sender. */
export function handoffStatusLabel(i: StatusInput): string {
  const to = i.names[i.toId] ?? i.toId;
  const fromViewer = i.viewerId === i.fromId;
  if (!fromViewer) return i.state;
  switch (i.state) {
    case 'New':
      return i.opened ? `Sent · ${to}'s AI has opened it` : `Sent · ${to}'s AI hasn't opened it`;
    case 'Accepted':
      return `Accepted by ${to}'s AI`;
    case 'Declined':
      return `Declined by ${to}'s AI`;
    case 'Done':
      return 'Done';
  }
}

/** UIL-03. Handoff ids whose text the recipient's side has started reading. */
export function openedHandoffIds(
  events: ReadonlyArray<{ type: string; payload?: unknown }>
): Set<string> {
  const out = new Set<string>();
  for (const e of events) {
    const id = (e.payload as { handoffId?: unknown } | null | undefined)?.handoffId;
    if (e.type === 'BodyPartServed' && typeof id === 'string') out.add(id);
  }
  return out;
}

/** UIL-06. Every date and time uses the en-US locale in the viewer's own time zone. */
export const DATE_LOCALE = 'en-US';

/** UIL-06. "Jan 6, 2025, 9:00 AM" in the viewer's time zone. */
export function formatDateTime(ts: number | string | Date, timeZone?: string): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (!Number.isFinite(d.getTime())) return String(ts);
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

/** UIL-06. "9:00 AM" in the viewer's time zone. */
export function formatClock(ts: number | Date, timeZone?: string): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (!Number.isFinite(d.getTime())) return String(ts);
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

/** UIL-04. The title of every 8-character fingerprint chip. */
export const FINGERPRINT_TITLE =
  "Fingerprint: first 8 characters of the text's SHA-256. One changed character changes it.";

/** UIL-12. Held-back, masked and refused items are protective outcomes, not errors. */
export function ruleTone(ruleId: string): 'blocked' | 'protected' {
  return /^(PRIV-(0[1-3]|06|13|18|19|20)|CLAIM-\d+|APPR-04)$/.test(ruleId)
    ? 'protected'
    : 'blocked';
}

/** UIL-11. What a hash is, so no hash shows without a label. */
export type HashKind = 'read' | 'approved' | 'submission' | 'file' | 'version';

export function hashText(kind: HashKind, hash: string): string {
  switch (kind) {
    case 'read':
      return `Read in full · ${hash}`;
    case 'approved':
      return `Approved version ${hash}`;
    case 'submission':
      return `Submission version ${hash}`;
    case 'file':
      return `File hash ${hash}`;
    default:
      return `Version ${hash}`;
  }
}

const MASKED_WORD: Record<string, string> = {
  phone: 'phone',
  rrn: 'ID number',
  credit_card: 'card number',
  bank_account: 'bank account',
  email: 'email',
};

/** UIL-12. "[masked:phone]" displays as "•••• (phone hidden)". The stored text keeps the marker. */
export function displayText(text: string): string {
  return text.replace(
    /\[masked:([a-z_]+)\]/g,
    (_m, kind: string) => `•••• (${MASKED_WORD[kind] ?? kind} hidden)`
  );
}
