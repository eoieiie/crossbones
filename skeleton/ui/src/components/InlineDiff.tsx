import { diffWords } from '../diff';

/** UIL-16. The new text with the old words struck and the new words inserted. */
export function InlineDiff({ before, after }: { before: string; after: string }) {
  return (
    <span className="cb-diff" data-testid="inline-diff">
      {diffWords(before, after).map((p, i) =>
        p.kind === 'del' ? (
          <del key={i}>{p.text}</del>
        ) : p.kind === 'ins' ? (
          <ins key={i}>{p.text}</ins>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </span>
  );
}
