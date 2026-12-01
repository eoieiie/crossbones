// VIS-10. Record mode: suppress the demo UI and enable arrow-key navigation.

/** Returns true only when the query has record=1. */
export function isRecordMode(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.get('record') === '1';
}

/** Reads record mode once from the current window location. */
export function useRecordMode(): boolean {
  return isRecordMode(window.location.search);
}

/** Attaches arrow-key listeners to the window (call it inside an effect; it is not a hook). While active, ArrowRight calls onNext
 * and ArrowLeft calls onBack, unless a modifier is held or focus is in an input/textarea/select/contenteditable element.
 * Returns a cleanup function. */
export function attachArrowKeys(
  active: boolean,
  onNext: () => void,
  onBack: () => void
): () => void {
  if (!active) return () => {};

  const handleKeyDown = (e: KeyboardEvent) => {
    // Ignore if any modifier is held.
    if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;

    // Ignore if focus is in an input, textarea, select, or contenteditable element.
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target && target.contentEditable === 'true')
    ) {
      return;
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onBack();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}
