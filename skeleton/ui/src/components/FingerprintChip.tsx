import { FINGERPRINT_TITLE, hashText, type HashKind } from '../labels';
import { useProof } from '../proof';

/** UIL-04, UIL-11. A labelled hash. It shows only when proof is on. */
export function FingerprintChip({
  fingerprint,
  kind = 'version',
}: {
  fingerprint: string;
  kind?: HashKind;
}) {
  if (!useProof()) return null;
  return (
    <code className="cb-chip" title={FINGERPRINT_TITLE}>
      {hashText(kind, fingerprint)}
    </code>
  );
}
