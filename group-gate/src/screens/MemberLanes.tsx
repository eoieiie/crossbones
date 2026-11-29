// GG-02, GG-13, GG-39, GG-50. One compact row: an avatar per member with name, role and task status.
import type { Handoff } from '@crossbones/core';
import { StatusDot } from '@crossbones/ui';
import type { RubricRow } from '../../app.config';

export interface MemberLanesProps {
  people: Array<{ id: string; name: string; role: string }>;
  rubric: RubricRow[];
  handoffs: Handoff[];
  /** Ids of members who have an agent. Each gets a small agent badge on the avatar. */
  agentOf: string[];
  /** Demo mode: the agents are scripted. The note is written once, below the row. */
  scripted: boolean;
}

export const SCRIPTED_NOTE = 'AI teammates are scripted in this demo';

export function MemberLanes({ people, rubric, handoffs, agentOf, scripted }: MemberLanesProps) {
  return (
    <div className="gg-lanes">
      <ul className="cb-list gg-people" aria-label="Who is doing what">
        {people.map((p) => {
          const mine = rubric
            .filter((r) => r.owner === p.id)
            .map((r) => ({ row: r, h: handoffs.find((h) => h.id === r.id) }));
          const current = mine.find((m) => m.h && m.h.state !== 'Done') ?? mine[mine.length - 1];
          const hasAgent = agentOf.includes(p.id);
          return (
            <li key={p.id} className="gg-person-card" data-person={p.id}>
              <span className="gg-person-avatar" aria-hidden="true">
                {p.name.slice(0, 1)}
                {hasAgent ? (
                  <span className="gg-agent-badge" title={`${p.name}'s agent`}>
                    AI
                  </span>
                ) : null}
              </span>
              <span className="gg-person-text">
                <strong>{p.name}</strong>
                <span className="cb-muted gg-person-role">
                  {p.role}
                  {hasAgent ? <span className="gg-sr"> with an AI agent</span> : null}
                </span>
                {current ? (
                  <span className="gg-person-task">
                    <span className="gg-trunc" title={current.row.label}>
                      {current.row.label}
                    </span>
                    <StatusDot state={current.h?.state ?? 'New'} />
                  </span>
                ) : (
                  <span className="gg-person-task cb-muted">Idle</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {scripted ? <p className="cb-muted gg-scripted">{SCRIPTED_NOTE}</p> : null}
    </div>
  );
}
