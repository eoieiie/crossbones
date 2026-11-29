export interface StoryRecapProps {
  /** Three short lines on what the story proved. */
  lines: readonly string[];
  /** The other app. The link shows only for an http or https URL. */
  otherApp?: { label: string; url?: string | undefined };
}

/** UIL-14. Shown after the last story step. */
export function StoryRecap({ lines, otherApp }: StoryRecapProps) {
  const url = otherApp?.url?.trim();
  const linked = url !== undefined && /^https?:\/\//i.test(url);
  return (
    <section className="cb-card cb-recap" aria-label="What this story proved">
      <h2>What this story proved</h2>
      <ul className="cb-list">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {linked && otherApp ? (
        <p>
          <a className="cb-btn" href={url}>
            {otherApp.label}
          </a>
        </p>
      ) : null}
    </section>
  );
}
