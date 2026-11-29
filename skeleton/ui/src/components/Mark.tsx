/** Two crossed bones in the app accent color. */
export function Mark({ size = 28 }: { size?: number }) {
  const bone = (
    <g>
      <line x1="6" y1="6" x2="26" y2="26" />
      <circle cx="5" cy="9" r="2.4" />
      <circle cx="9" cy="5" r="2.4" />
      <circle cx="27" cy="23" r="2.4" />
      <circle cx="23" cy="27" r="2.4" />
    </g>
  );
  return (
    <svg
      className="cb-mark"
      role="img"
      aria-label="Crossbones"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    >
      {bone}
      <g transform="translate(32 0) scale(-1 1)">{bone}</g>
    </svg>
  );
}
