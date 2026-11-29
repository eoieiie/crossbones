// UIL-11. The "Show proof" switch: off by default, also set by ?proof=1. Off hides raw hashes and
// rule-ID chips; on brings them back with a label on every hash.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** UIL-11. True for ?proof=1 (or ?proof=true). */
export function readProofParam(search: string): boolean {
  const v = new URLSearchParams(search).get('proof');
  return v === '1' || v === 'true';
}

interface ProofState {
  proof: boolean;
  setProof: (on: boolean) => void;
}

const ProofContext = createContext<ProofState>({ proof: false, setProof: () => undefined });

/** Keeps the URL in step with the switch, so a reset or a shared link keeps the choice. */
function syncUrl(on: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (on) url.searchParams.set('proof', '1');
    else url.searchParams.delete('proof');
    window.history.replaceState(window.history.state, '', url);
  } catch {
    // The switch still works without a URL.
  }
}

export function ProofProvider({ initial, children }: { initial?: boolean; children: ReactNode }) {
  const [proof, set] = useState<boolean>(
    () =>
      initial ?? (typeof window !== 'undefined' ? readProofParam(window.location.search) : false)
  );
  const setProof = useCallback((on: boolean) => {
    set(on);
    syncUrl(on);
  }, []);
  const value = useMemo(() => ({ proof, setProof }), [proof, setProof]);
  return <ProofContext.Provider value={value}>{children}</ProofContext.Provider>;
}

/** UIL-11. Whether proof (hashes, rule-ID chips) is shown. */
export function useProof(): boolean {
  return useContext(ProofContext).proof;
}

export function ProofSwitch() {
  const { proof, setProof } = useContext(ProofContext);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={proof}
      className="cb-btn cb-proof-switch"
      onClick={() => setProof(!proof)}
    >
      <span className="cb-proof-track" aria-hidden="true">
        <span className="cb-proof-thumb" />
      </span>
      Show proof
    </button>
  );
}
