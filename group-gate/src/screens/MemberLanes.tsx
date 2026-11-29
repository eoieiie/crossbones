// GG-02, GG-13, GG-39, GG-50. One compact row: an avatar per member with name, role and task status.
import type { Handoff } from '@crossbones/core';
import type { RubricRow } from '../../app.config';
import { rubricStatus } from '../gate-view';

export interface MemberLanesProps {
  people: Array<{ id: string; name: string; role: string }>;
  rubric: RubricRow[];
  handoffs: Handoff[];
  /** Ids of members who have an agent. Each gets a small agent badge on the avatar. */
  agentOf: string[];
  /** Demo mode: the agents are scripted. The note is written once, below the row. */
  scripted: boolean;
  /** Rubric rows a guard currently blocks, for example the flagged comment. */
  blockedRows?: string[];
}

export const SCRIPTED_NOTE = "Each student's AI agent is scripted in this demo.";

export function MemberLanes({
  people,
  rubric,
  handoffs,
  agentOf,
  scripted,
  blockedRows = [],
}: MemberLanesProps) {
  return (
    <div className="gg-lanes">
      <ul className="cb-list gg-people" aria-label="Who is doing what">
        {people.map((p) => {
          const mine = rubric
            .filter((r) => r.owner === p.id)
            .map((r) => ({
              row: r,
              status: rubricStatus({
                evidenceCount: handoffs.find((h) => h.id === r.id)?.evidence.length ?? 0,
                blocked: blockedRows.includes(r.id),
              }),
            }));
          // GG-62: people show what they are working on, not a handoff state.
          const open = mine.find((m) => m.status !== 'Ready');
          const current = open ?? mine[mine.length - 1];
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
                    <span className="gg-trunc" title={`${current.row.label}: ${current.status}`}>
                      {open ? 'Working on' : 'Finished'} {current.row.label}
                    </span>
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
