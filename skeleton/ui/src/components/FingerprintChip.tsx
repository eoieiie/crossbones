import { FINGERPRINT_TITLE, hashText, type HashKind } from '../labels';
import { useProof } from '../proof';

/** UIL-04, UIL-11. A labelled hash. It shows only when proof is on. */
export function FingerprintChip({
  fingerprint,
  kind = 'version',
  lead,
}: {
  fingerprint: string;
  kind?: HashKind;
  /** UIL-15. A separator such as " · " that shows only together with the chip. */
  lead?: string;
}) {
  const proof = useProof();
  if (!proof || !fingerprint) return null;
  return (
    <>
      {lead ?? null}
      <code className="cb-chip" title={FINGERPRINT_TITLE}>
        {hashText(kind, fingerprint)}
      </code>
    </>
  );
}
