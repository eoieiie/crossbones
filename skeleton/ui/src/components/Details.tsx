import type { ReactNode } from 'react';

/** UIL-05. Receipt ids and full hashes sit behind a "Details" disclosure. */
export function Details({ children, label = 'Details' }: { children: ReactNode; label?: string }) {
  return (
    <details className="cb-details">
      <summary>{label}</summary>
      <div className="cb-details-body">{children}</div>
    </details>
  );
}
