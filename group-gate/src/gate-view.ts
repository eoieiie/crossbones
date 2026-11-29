// GG-15, GG-17, GG-19 to GG-21, GG-24. Arranges what core and the adapters computed for display.
// Quorum, approval validity and guard results come from the gate status; nothing is recomputed here.
import type { GateStatusView } from '@crossbones/ui';

export interface BlockerView {
  key: string;
  ruleId: string;
  /** One to four words. */
  label: string;
  /** The full reason, for the title attribute. */
  title: string;
}

export interface GateView {
  /** People with an approval on the current hash, in the order of `people`. */
  approved: string[];
  /** People whose earlier approval no longer counts. */
  stale: string[];
  count: number;
  total: number;
  quorumMet: boolean;
  blockers: BlockerView[];
  state: 'open' | 'closed' | 'submitted';
}

const GUARD_LABELS: Array<[prefix: string, label: string]> = [
  ['META-', 'Meta-language'],
  ['PRIV-', 'Private info'],
  ['CLAIM-', 'Completion claim'],
  ['GATE-05', 'Already submitted'],
];

function guardLabel(ruleId: string): string {
  return GUARD_LABELS.find(([p]) => ruleId.startsWith(p))?.[1] ?? 'Guard hit';
}

/** GG-14, GG-15. One EVID blocker per rubric item with no evidence item. */
export function evidenceBlockers(
  rows: ReadonlyArray<{ id: string; label: string; evidenceCount: number }>
): BlockerView[] {
  return rows
    .filter((r) => r.evidenceCount === 0)
    .map((r) => ({
      key: `EVID-01:${r.id}`,
      ruleId: 'EVID-01',
      label: `${r.label} needs evidence`,
      title: `${r.label} has no evidence item, so it is not counted`,
    }));
}

export function guardBlockers(status: Pick<GateStatusView, 'blockers'>): BlockerView[] {
  return status.blockers.map((b, i) => ({
    key: `${b.ruleId}:${i}`,
    ruleId: b.ruleId,
    label: guardLabel(b.ruleId),
    title: b.hint ? `${b.reason}. ${b.hint}` : b.reason,
  }));
}

/** GG-19 to GG-21: open only when the core quorum is met and no blocker is listed. */
export function deriveGate(
  status: Pick<GateStatusView, 'approvedBy' | 'staleBy' | 'quorumMet' | 'blockers' | 'status'>,
  extra: BlockerView[],
  people: ReadonlyArray<{ id: string }>
): GateView {
  const order = people.map((p) => p.id);
  const inOrder = (ids: string[]): string[] => order.filter((id) => ids.includes(id));
  const blockers = [...guardBlockers(status), ...extra];
  const submitted = status.status === 'executed';
  return {
    approved: inOrder(status.approvedBy),
    stale: inOrder(status.staleBy),
    count: inOrder(status.approvedBy).length,
    total: people.length,
    quorumMet: status.quorumMet,
    blockers,
    state: submitted ? 'submitted' : status.quorumMet && blockers.length === 0 ? 'open' : 'closed',
  };
}
