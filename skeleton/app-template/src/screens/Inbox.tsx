import { useState } from 'react';
import type { CrossbonesError, Handoff } from '@crossbones/core';
import { HandoffCard, HandoffDetail } from '@crossbones/ui';

export interface InboxProps {
  humanId: string;
  handoffs: Handoff[];
  names: Record<string, string>;
  error?: CrossbonesError | null;
  onAccept: (id: string, fingerprint: string) => void;
  onDecline: (id: string) => void;
}

export function Inbox({ humanId, handoffs, names, error, onAccept, onDecline }: InboxProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const mine = handoffs.filter((h) => h.toPrincipal === humanId || h.fromPrincipal === humanId);
  const open = mine.find((h) => h.id === openId);
  return (
    <div className="cb-cols">
      <ul className="cb-list" aria-label="Handoffs">
        {mine.map((h) => (
          <li key={h.id}>
            <HandoffCard handoff={h} names={names} onOpen={setOpenId} />
          </li>
        ))}
        {mine.length === 0 ? <li className="cb-muted">No handoffs.</li> : null}
      </ul>
      {open ? (
        <HandoffDetail
          handoff={open}
          canAct={open.toPrincipal === humanId}
          error={error ?? null}
          onAccept={(fp) => onAccept(open.id, fp)}
          onDecline={() => onDecline(open.id)}
        />
      ) : null}
    </div>
  );
}
