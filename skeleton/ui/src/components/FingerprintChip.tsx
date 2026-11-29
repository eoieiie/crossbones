export function FingerprintChip({ fingerprint }: { fingerprint: string }) {
  return (
    <code className="cb-chip" aria-label={`Fingerprint ${fingerprint}`}>
      {fingerprint}
    </code>
  );
}
