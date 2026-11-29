import { createContext, useContext, type ReactNode } from 'react';

const HintContext = createContext<string | null>(null);

/** UIL-19. `current` is the focus key of the card the last story step changed, or null. */
export function StoryHintProvider({
  current,
  children,
}: {
  current: string | null;
  children: ReactNode;
}) {
  return <HintContext.Provider value={current}>{children}</HintContext.Provider>;
}

/** UIL-19. A short line inside the current story card. */
export function StoryHint({ focusKey }: { focusKey: string }) {
  const current = useContext(HintContext);
  if (current === null || current !== focusKey) return null;
  return (
    <p className="cb-story-hint" data-testid="story-hint">
      Press Next to continue
    </p>
  );
}
