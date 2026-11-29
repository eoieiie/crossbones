import { useId, useState, type ReactNode } from 'react';

export interface TabSpec {
  id: string;
  label: string;
  content: ReactNode;
}

/** Tabs keep the layout to one column at 360px. */
export function Tabs({
  tabs,
  initial,
  active: controlled,
  onChange,
}: {
  tabs: TabSpec[];
  initial?: string;
  /** UIL-13. When given, the caller decides which tab is open. */
  active?: string;
  onChange?: (id: string) => void;
}) {
  const [own, setOwn] = useState(initial ?? tabs[0]?.id);
  const active = controlled ?? own;
  const setActive = (id: string): void => {
    setOwn(id);
    onChange?.(id);
  };
  const base = useId();
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  return (
    <div>
      <div role="tablist" className="cb-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${base}-${t.id}`}
            aria-selected={t.id === current?.id}
            aria-controls={`${base}-panel`}
            className="cb-tab"
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel`}
        aria-labelledby={current ? `${base}-${current.id}` : undefined}
      >
        {current?.content}
      </div>
    </div>
  );
}
