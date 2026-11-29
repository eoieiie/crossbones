import { FINGERPRINT_TITLE } from '../labels';

export function FingerprintChip({ fingerprint }: { fingerprint: string }) {
  return (
    <code className="cb-chip" aria-label={`Fingerprint ${fingerprint}`} title={FINGERPRINT_TITLE}>
      {fingerprint}
    </code>
  );
}
