// UIL-13. Scrolls the card a story step changed into view and highlights it for 1.5 seconds.
export const FLASH_MS = 1500;

const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/** Finds `[data-focus-key=key]` under `root`, scrolls it into view and sets `data-flash`. */
export function flashCard(root: Document | Element, key: string): boolean {
  const el = [...root.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (e) => e.getAttribute('data-focus-key') === key
  );
  if (!el) return false;
  if (typeof el.scrollIntoView === 'function')
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const running = timers.get(el);
  if (running) clearTimeout(running);
  el.setAttribute('data-flash', 'true');
  timers.set(
    el,
    setTimeout(() => {
      el.removeAttribute('data-flash');
      timers.delete(el);
    }, FLASH_MS)
  );
  return true;
}
