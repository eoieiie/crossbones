import { useEffect, useId, useState } from 'react';

const QUERY = '(min-width: 900px)';

function useWideScreen(): boolean {
  const read = (): boolean =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(QUERY).matches
      : true;
  const [wide, setWide] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(QUERY);
    const on = (): void => setWide(list.matches);
    on();
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, []);
  return wide;
}

export interface PersonPickerProps {
  people: ReadonlyArray<{ id: string; name: string }>;
  value: string;
  onChange: (id: string) => void;
  label?: string;
}

/** UIL-20. The one person picker: segmented buttons at 900 px and wider, a dropdown below. */
export function PersonPicker({ people, value, onChange, label = 'Viewing as' }: PersonPickerProps) {
  const wide = useWideScreen();
  const id = useId();
  if (wide) {
    return (
      <div className="cb-row cb-picker">
        <span id={id} className="cb-muted">
          {label}
        </span>
        <div className="cb-segments" role="group" aria-labelledby={id}>
          {people.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={value === p.id}
              onClick={() => onChange(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <label className="cb-row cb-picker">
      <span className="cb-muted">{label}</span>
      <select className="cb-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
