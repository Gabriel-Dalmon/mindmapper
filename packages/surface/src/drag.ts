// Fingers and the mouse on a surface that pans and zooms, with cards marked by `data-id` that can be tapped or moved.
import { between, noLateClicks, onLeave } from './fingers.ts';

export interface Lift {
  id: string;
  dx: number;
  dy: number;
}
/** What is looked at: moved by changing x and y, then drawn. */
export interface View {
  x: number;
  y: number;
  z: number;
  draw(): void;
  zoom(k: number, cx: number, cy: number): void;
}
export interface Handlers {
  tap(id: string): void;
  /** Left out where nothing can be moved. */
  lift?(l: Lift | null): void;
  drop?(l: Lift): void;
  /** The last finger is gone. */
  rest?(): void;
  /** A selector for what lies on the surface and takes its own taps. */
  but?: string;
}
const HOLD = 380,
  SLOP = 8;
/** One finger pans, two zoom, a long press or the mouse picks a card up. */
export function attach(el: HTMLElement, view: View, on: Handlers) {
  const pts = new Map<number, { x: number; y: number }>(),
    end = new AbortController(),
    { signal } = end;
  let down: { id: string | null; x: number; y: number; vx: number; vy: number; moved: boolean; mouse: boolean } | null =
      null,
    lift: Lift | null = null,
    hold: ReturnType<typeof setTimeout> | undefined,
    still: ReturnType<typeof setTimeout> | undefined,
    apart: { d: number; x: number; y: number } | null = null;
  const reset = () => {
    clearTimeout(hold);
    pts.clear();
    apart = down = null;
    if (lift) on.lift?.((lift = null));
  };
  const pick = () => {
    if (!down?.id || !on.lift) return;
    navigator.vibrate?.(12);
    on.lift((lift = { id: down.id, dx: 0, dy: 0 }));
  };
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button || (on.but && (e.target as Element).closest(on.but))) return;
      if (e.isPrimary) reset(); // a finger whose lifting was never reported must not count
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      if (pts.size === 2) {
        clearTimeout(hold);
        if (lift) on.lift?.((lift = null));
        if (down) down.moved = true;
        apart = between(pts);
      } else if (pts.size === 1) {
        const id = (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id ?? null,
          mouse = e.pointerType === 'mouse';
        down = { id, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, mouse };
        if (id && !mouse) hold = setTimeout(pick, HOLD);
      }
    },
    { signal },
  );
  el.addEventListener(
    'pointermove',
    (e) => {
      const p = pts.get(e.pointerId);
      if (!p || !down) return;
      Object.assign(p, { x: e.clientX, y: e.clientY });
      if (apart && pts.size === 2) {
        const now = between(pts);
        view.x += now.x - apart.x;
        view.y += now.y - apart.y;
        view.zoom(now.d / apart.d, now.x, now.y);
        apart = now;
        return;
      }
      const dx = e.clientX - down.x,
        dy = e.clientY - down.y;
      if (!down.moved) {
        if (Math.hypot(dx, dy) < SLOP) return;
        down.moved = true;
        clearTimeout(hold);
        if (down.mouse && down.id) pick();
      }
      if (lift) on.lift?.((lift = { ...lift, dx: dx / view.z, dy: dy / view.z }));
      else if (pts.size === 1 && !apart) {
        view.x = down.vx + dx;
        view.y = down.vy + dy;
        view.draw();
      }
    },
    { signal },
  );
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(hold);
    if (pts.size) return;
    const was = down,
      held = lift;
    apart = down = lift = null;
    on.rest?.();
    if (held) {
      on.lift?.(null);
      if (e.type === 'pointerup' && was?.moved) on.drop?.(held);
    } else if (e.type === 'pointerup' && was?.id && !was.moved) on.tap(was.id);
  };
  el.addEventListener('pointerup', up, { signal });
  el.addEventListener('pointercancel', up, { signal });
  noLateClicks(el, on.but, signal);
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      clearTimeout(still);
      still = setTimeout(() => on.rest?.(), 200);
      if (e.ctrlKey || e.metaKey) return view.zoom(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
      view.x -= e.deltaX;
      view.y -= e.deltaY;
      view.draw();
    },
    { signal, passive: false },
  );
  onLeave(reset, signal);
  return () => {
    end.abort();
    clearTimeout(still);
    reset();
  };
}
