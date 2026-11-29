// GG-02, GG-13, GG-39. One lane per member: the current rubric item and its status.
import type { Handoff } from '@crossbones/core';
import { ActivityStrip, type Activity } from '@crossbones/ui';
import type { RubricRow } from '../../app.config';

export interface MemberLanesProps {
  people: Array<{ id: string; name: string }>;
  rubric: RubricRow[];
  handoffs: Handoff[];
  /** Scripted agents, shown only in demo mode. */
  agents: Array<{ id: string; name: string }>;
}

export function MemberLanes({ people, rubric, handoffs, agents }: MemberLanesProps) {
  const items: Activity[] = people.map((p) => {
    const mine = rubric
      .filter((r) => r.owner === p.id)
      .map((r) => ({ row: r, h: handoffs.find((h) => h.id === r.id) }));
    const current = mine.find((m) => m.h && m.h.state !== 'Done') ?? mine[mine.length - 1];
    return {
      id: p.id,
      name: p.name,
      kind: 'human' as const,
      doing: current ? `${current.row.label}, ${current.h?.state ?? 'New'}` : 'idle',
    };
  });
  const agentItems: Activity[] = agents.map((a) => ({
    id: a.id,
    name: a.name,
    kind: 'agent' as const,
    doing: 'scripted demo agent',
  }));
  return (
    <div className="gg-lanes">
      <ActivityStrip items={[...items, ...agentItems]} />
    </div>
  );
}
