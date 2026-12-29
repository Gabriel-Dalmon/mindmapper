// What the board's map and the surfaces of their own have in common in how they are touched.
import type { Spot } from './types.ts';

/** Two fingers: how far apart they are, and the point between them. */
export function between(fingers: Map<number, Spot>) {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
/** Everything stops when the page is left, because the browser never says that the fingers were lifted. */
export function onLeave(stop: () => void, signal: AbortSignal) {
  addEventListener('blur', stop, { signal });
  document.addEventListener('visibilitychange', () => document.hidden && stop(), { signal });
}
export const noClick = (e: Event) => {
  if (e.cancelable) e.preventDefault();
};
/**
 * Cancels the click a touch would produce late, or it lands on whatever has just opened there. Moves are cancelled too:
 * the browser otherwise takes a flick for scrolling that still goes on, and swallows the next tap. Do not cancel
 * touchstart: browsers then deliver every move a frame late. `but` keeps its clicks.
 */
export function noLateClicks(el: HTMLElement, but: string | undefined, signal: AbortSignal) {
  el.addEventListener('touchend', (e) => !(but && (e.target as Element).closest(but)) && noClick(e), {
    signal,
    passive: false,
  });
  el.addEventListener('touchmove', noClick, { signal, passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
}
