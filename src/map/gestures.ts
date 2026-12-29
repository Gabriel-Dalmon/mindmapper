// Fingers and the mouse on the map.
// Touch: one finger pans from anywhere, two zoom. A block moves by its handle, after a long press, or (small blocks) once selected.
// Mouse: any block drags. Every new first finger resets the state, so a lost finger-up can never jam the map.
import { change, S } from '../core/store';
import { find, must } from '../core/tree';
import { isRegion, ownSize } from '../core/layout';
import { reflow } from '../core/spacing';
import { contains } from '../core/shape';
import type { Box, Rect, Spot } from '../core/types';
import { boxOf, dropAll, insideOf } from '../core/several';
import { snap } from '../core/snap';
import { select } from '../state/moving';
import { dropGrip, gripAt, pullGrip, tapGrip, type Held } from '../state/links';
import { isPicked, pick, pickIn, startPicking, togglePick, tops } from '../state/several';
import { area, holdAt, moveHold, scaleArea, takeHold, tapHold, type Corner, type Hold } from '../state/shape';
import { doing, ui, type Lift } from '../state/ui';
import { $ } from '../dom';
import { camera, toWorld } from './camera';
import { scene } from './scene';

/** What the map tells the app. */
export interface Handlers {
  enter(id: string): void;
  select(): void;
  tap(id: string): void;
  tapLink(id: string): void;
  /** An @name in the note of a block. */
  tapRef(id: string, key: string): void;
  clear(p: Spot): void;
  create(p: Spot): void;
  moved(id: string, into: string | null): void;
  linkTo(id: string | null, p: Spot): void;
  /** A tap while an arrow is drawn. */
  drawTo(p: Spot): void;
}
/** One finger or the mouse, from down to up. */
interface Drag {
  mode: 'press' | 'pan' | 'move' | 'size' | 'dot' | 'area' | 'box';
  /** Part of the selected link. */
  grip?: Held;
  id: string | null;
  link?: string;
  ref?: string;
  fold: boolean;
  /** Where it went down, where it is now, and where the view was. */
  px: number;
  py: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  trail: [t: number, x: number, y: number][];
  moved: boolean;
  /** Moving picks the block up instead of panning. */
  lift: boolean;
  /** What was selected before a long press. */
  was?: string | null;
  move?: Lift & { start: Spot };
  /** A box being drawn around blocks: where it began on the board, and what was chosen before. */
  around?: { from: Spot; before: Set<string> };
  size?: { w: number; h: number; key: string };
  /** Part of a shape being drawn. */
  hold?: Hold;
  /** The outline around a subgraph, by one of its corners. */
  area?: { from: Box; corner: Corner; key: string };
}
type Move = NonNullable<Drag['move']>;

const now = ui.getState;
let stage: HTMLElement,
  on: Handlers,
  drag: Drag | null = null;
const pts = new Map<number, Spot>(),
  SLOP = 6,
  TAP = 16,
  calm = matchMedia('(prefers-reduced-motion: reduce)');
let hold: ReturnType<typeof setTimeout> | undefined,
  pinch: (Spot & { d: number }) | null = null,
  lastTap = { t: 0, x: 0, y: 0 },
  dwell: { id: string; t: number } | null = null,
  raf = 0,
  glide = 0,
  pressed: HTMLElement | null = null;
const cancelHold = () => {
  clearTimeout(hold);
  hold = undefined;
};
const unpress = () => {
  if (pressed) {
    pressed.classList.remove('press');
  }
  pressed = null;
};
const stop = () => {
  cancelAnimationFrame(glide);
  glide = 0;
};
function reset() {
  cancelHold();
  unpress();
  stop();
  cancelAnimationFrame(raf);
  pts.clear();
  pinch = null;
  dwell = null;
  const was = drag;
  drag = null;
  letGo(was);
}
// What a gesture that ended without a proper finger-up leaves to finish.
function letGo(was: Drag | null) {
  if (was?.grip) ui.setState({ aim: null });
  if (was?.around) endBox(was.around.before);
  if (was?.move) ui.setState({ lift: null });
  else if (was?.size && was.moved) change((b) => reflow(b, was.id!), was.size.key);
}
/** From here on the finger draws a box around blocks, to choose them as well as those in `before`. */
function startBox(drag: Drag, before: Set<string>) {
  drag.mode = 'box';
  drag.around = { from: toWorld(drag.px, drag.py), before };
  edge();
}
/** Draws the box where the finger is now. Straight to the page, as it moves with every frame. */
function drawBox(drag: Drag, { from, before }: NonNullable<Drag['around']>) {
  const to = toWorld(drag.x, drag.y),
    a = {
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      w: Math.abs(to.x - from.x),
      h: Math.abs(to.y - from.y),
    },
    el = $('around');
  el.hidden = false;
  el.style.transform = `translate(${a.x}px,${a.y}px)`;
  el.style.width = a.w + 'px';
  el.style.height = a.h + 'px';
  pickIn(a, before);
}
/** `back`: what was chosen before, when the box does not count. */
function endBox(back?: Set<string>) {
  cancelAnimationFrame(raf);
  $('around').hidden = true;
  if (back) pick(back);
}
function grab(drag: Drag, id: string) {
  const frozen = scene(),
    all = doing('pick') ? tops() : [id];
  unpress();
  drag.mode = 'move';
  drag.id = id;
  drag.move = {
    id,
    dx: 0,
    dy: 0,
    start: toWorld(drag.px, drag.py),
    frozen,
    into: now().root,
    guides: [],
    tops: all,
    set: insideOf(S.board, all),
  };
  ui.setState({ lift: drag.move });
  navigator.vibrate?.(12);
  edge();
}
function target(drag: Drag, m: Move) {
  const p = toWorld(drag.x, drag.y);
  let best: Rect | null = null;
  for (const [id, r] of m.frozen)
    if (
      r.visible &&
      !m.set.has(id) &&
      (r.poly
        ? contains(r.poly, p.x - r.x, p.y - r.y)
        : p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) &&
      (!best || r.depth > best.depth)
    )
      best = r;
  if (!best) {
    dwell = null;
    return now().root;
  }
  // a region takes in what is put on it at once, but another region may lie over it
  if (best.box || (isRegion(best.b) && best.open && !m.frozen.get(m.id)?.b.shape)) {
    dwell = null;
    return best.b.id;
  }
  if (dwell?.id !== best.b.id) dwell = { id: best.b.id, t: performance.now() };
  if (performance.now() - dwell.t > 450) return best.b.id;
  return best.b.parent;
}
function edge() {
  // runs while a block is held: follow the finger, scroll at the edges
  cancelAnimationFrame(raf);
  if (!drag?.move && !drag?.around) return;
  const r = camera.box(),
    s = (v: number, lo: number, hi: number) => (v < lo + 36 ? 7 : v > hi - 36 ? -7 : 0);
  if (drag.moved) {
    const ex = s(drag.x, r.left, r.right),
      ey = s(drag.y, r.top, r.bottom);
    if (ex || ey) {
      camera.move(ex, ey);
    }
  }
  if (drag.move) follow(drag, drag.move);
  else if (drag.around) drawBox(drag, drag.around);
  raf = requestAnimationFrame(edge);
}
/** The same way, but so that it lines up with the blocks in sight it would stand among. */
function lineUp({ frozen, tops, set }: Move, { dx, dy }: { dx: number; dy: number }, into: string | null) {
  const mine = boxOf(frozen, tops)!,
    r = camera.box(),
    from = toWorld(r.left, r.top),
    to = toWorld(r.right, r.bottom),
    others = [...frozen.values()].filter(
      (o) =>
        o.visible &&
        !set.has(o.b.id) &&
        (o.b.parent || null) === into &&
        o.x < to.x &&
        o.y < to.y &&
        o.x + o.w > from.x &&
        o.y + o.h > from.y,
    ),
    by = snap({ ...mine, x: mine.x + dx, y: mine.y + dy }, others, 8 / camera.z);
  return { dx: dx + by.dx, dy: dy + by.dy, guides: by.guides };
}
function follow(drag: Drag, m: Move) {
  const p = toWorld(drag.x, drag.y),
    into = drag.moved ? target(drag, m) : now().root,
    to = { dx: p.x - m.start.x, dy: p.y - m.start.y },
    { dx, dy, guides } = drag.moved && now().snap ? lineUp(m, to, into) : { ...to, guides: [] };
  if (dx !== m.dx || dy !== m.dy || into !== m.into) {
    drag.move = { ...m, dx, dy, into, guides };
    ui.setState({ lift: drag.move });
  }
}
function drop(was: Drag, { id, into, dx, dy, tops }: Move) {
  drag = null;
  cancelAnimationFrame(raf);
  dwell = null;
  if (was.moved) {
    const { root } = now(),
      before = must(S.board, id).parent || null,
      // over the place it came from, each stays in its own
      stay = into === before || (!tops.includes(id) && into === root);
    change((b) => dropAll(b, scene(), root, tops, { dx, dy, into, stay }));
    if (!stay) on.moved(id, into);
  }
  ui.setState({ lift: null });
}
const startPinch = () => {
  const [a, b] = [...pts.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
function down(e: PointerEvent) {
  const at = e.target as Element;
  if (at.closest('#toast,#detail,#legend') || e.button > 1) return;
  if (e.isPrimary) reset(); // a first finger means no other is down, whatever we were told
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {}
  if (e.pointerType === 'touch') at.addEventListener('touchend', noClick, { once: true, passive: false });
  camera.forgetFrame();
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const typing = document.activeElement;
  if (typing instanceof HTMLElement && typing.closest('#sheet')) typing.blur();
  if (pts.size === 2) {
    cancelHold();
    unpress();
    cancelAnimationFrame(raf);
    const was = drag;
    drag = null;
    letGo(was);
    pinch = startPinch();
    return;
  }
  if (pts.size > 2) return;
  const fresh = (): Drag => ({
    mode: 'press',
    id: null,
    fold: false,
    px: e.clientX,
    py: e.clientY,
    x: e.clientX,
    y: e.clientY,
    vx: camera.x,
    vy: camera.y,
    t: performance.now(),
    trail: [],
    moved: false,
    lift: false,
  });
  if (doing('shape')) {
    drag = { ...fresh(), hold: holdAt(toWorld(e.clientX, e.clientY)) };
    return;
  }
  const line = at.closest<HTMLElement>('[data-link]')?.dataset.link,
    grip = now().link ? gripAt(toWorld(e.clientX, e.clientY), !!line && line === now().link) : undefined;
  if (grip) {
    drag = { ...fresh(), grip };
    return;
  }
  const corner = at.closest<HTMLElement>('[data-corner]')?.dataset.corner as Corner | undefined,
    lies = corner && area();
  if (corner && lies) {
    drag = { ...fresh(), area: { from: lies, corner, key: 'area' + Date.now() } };
    return;
  }
  const el = at.closest<HTMLElement>('[data-id]'),
    id = el?.dataset.id || null,
    r = scene().get(id ?? ''),
    mouse = e.pointerType === 'mouse',
    fold = !!at.closest('.fold'),
    aiming = !!(doing('link') || doing('arrow')),
    { sel } = now();
  if (mouse && e.shiftKey && !now().task) startPicking(sel ? [sel] : []);
  const picking = !!doing('pick');
  drag = {
    ...fresh(),
    id,
    link: line,
    // names on a card too small to read are not what was meant
    ref: camera.z > 0.6 ? at.closest<HTMLElement>('[data-ref]')?.dataset.ref : undefined,
    fold,
    lift: picking
      ? !!id && isPicked(id)
      : !!id && !fold && !aiming && (mouse || !!at.closest('.grip') || (now().sel === id && !r?.box)),
  };
  if (r && at.closest('.size')) {
    drag.mode = 'size';
    drag.size = { ...(r.b.shape ? ownSize(r.b) : { w: r.w, h: r.h }), key: 'size' + Date.now() };
    return;
  }
  if (el) {
    pressed = el;
    el.classList.add('press');
  } // answer the finger at once
  // Long press lifts small blocks only: resting a thumb on a big one is nearly always the start of a pan.
  if (id && !mouse && !aiming && !picking && !fold && !r?.box)
    hold = setTimeout(() => {
      if (drag?.mode === 'press') {
        drag.was = now().sel;
        select(id);
        grab(drag, id);
        on.select();
      }
    }, 420);
  // On the empty map it starts choosing several, with a box from there.
  else if (!id && !line && !mouse && !aiming && !picking && !now().walk && !now().show)
    hold = setTimeout(() => {
      if (drag?.mode !== 'press') return;
      startPicking();
      startBox(drag, new Set());
    }, 480);
}
function move(e: PointerEvent) {
  const old = pts.get(e.pointerId);
  if (!old) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    if (pts.size < 2) return;
    const n = startPinch();
    camera.x += n.x - pinch.x;
    camera.y += n.y - pinch.y;
    camera.zoom(n.d / pinch.d, n.x, n.y);
    pinch = n;
    return;
  }
  if (!drag) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  if (!drag.moved && Math.hypot(drag.x - drag.px, drag.y - drag.py) < SLOP) return;
  const first = !drag.moved;
  drag.moved = true;
  cancelHold();
  if (drag.hold) {
    if (first) {
      drag.mode = 'dot';
      drag.hold = takeHold(drag.hold);
    }
    // it keeps its distance from the finger, which would hide it otherwise
    const { p } = drag.hold;
    return moveHold(drag.hold, {
      x: p.x + (drag.x - drag.px) / camera.z,
      y: p.y + (drag.y - drag.py) / camera.z,
    });
  }
  if (drag.grip) {
    drag.mode = 'dot';
    const { p } = drag.grip;
    pullGrip(drag.grip, { x: p.x + (drag.x - drag.px) / camera.z, y: p.y + (drag.y - drag.py) / camera.z });
    S.at = Date.now();
    return;
  }
  if (drag.area) {
    drag.mode = 'area';
    const by = { x: (drag.x - drag.px) / camera.z, y: (drag.y - drag.py) / camera.z };
    scaleArea(drag.area.from, drag.area.corner, by, drag.area.key);
    S.at = Date.now();
    return;
  }
  if (drag.mode === 'press' && first) {
    unpress();
    const chosen = doing('pick')?.ids;
    if (chosen && !drag.lift) startBox(drag, chosen);
    else if (drag.lift && drag.id) {
      if (!chosen) select(drag.id);
      grab(drag, drag.id);
      on.select();
    } else {
      drag.mode = 'pan';
      camera.move(drag.x - drag.px, drag.y - drag.py);
      return;
    }
  }
  if (drag.mode === 'pan') {
    camera.x += e.clientX - old.x;
    camera.y += e.clientY - old.y;
    drag.trail.push([performance.now(), e.clientX, e.clientY]);
    if (drag.trail.length > 6) drag.trail.shift();
    camera.draw();
  }
  if (drag.move) return follow(drag, drag.move);
  if (drag.size) {
    const d = drag,
      from = drag.size;
    change((b) => {
      const it = must(b, d.id!);
      it.w = Math.max(it.shape ? 48 : 96, Math.round(from.w + (d.x - d.px) / camera.z));
      it.h = Math.max(48, Math.round(from.h + (d.y - d.py) / camera.z));
    }, from.key);
    S.at = Date.now();
  }
}
function coast(trail: Drag['trail']) {
  // the board keeps a little momentum after a flick
  const a = trail[0],
    b = trail.at(-1)!,
    now = performance.now();
  if (calm.matches || trail.length < 3 || now - b[0] > 60) return;
  let vx = (b[1] - a[1]) / Math.max(16, b[0] - a[0]),
    vy = (b[2] - a[2]) / Math.max(16, b[0] - a[0]),
    last = now;
  if (Math.hypot(vx, vy) < 0.25) return;
  const go = (t: number) => {
    const dt = Math.min(40, Math.max(0, t - last));
    last = t;
    camera.x += vx * dt;
    camera.y += vy * dt;
    const k = Math.exp(-dt / 180);
    vx *= k;
    vy *= k;
    camera.draw();
    glide = Math.hypot(vx, vy) > 0.03 ? requestAnimationFrame(go) : 0;
  };
  glide = requestAnimationFrame(go);
}
// The corner of a card: into a subgraph, contents in or out of sight, or the whole text.
function foldTap(id: string) {
  if (find(S.board, id)?.graph) return on.enter(id);
  change((b) => {
    const it = must(b, id);
    if (b.blocks.some((k) => k.parent === id)) it.open = it.open === false;
    else if (it.full) delete it.full;
    else it.full = true;
    reflow(b, id);
  });
}
function up(e: PointerEvent) {
  if (!pts.delete(e.pointerId)) return;
  cancelHold();
  unpress();
  const lost = e.type === 'pointercancel';
  if (pinch) {
    // lifting one of two fingers carries on as a pan
    if (pts.size >= 2) {
      pinch = startPinch();
      return;
    }
    pinch = null;
    if (pts.size) {
      const p = [...pts.values()][0];
      drag = {
        mode: 'pan',
        id: null,
        fold: false,
        px: p.x,
        py: p.y,
        x: p.x,
        y: p.y,
        vx: camera.x,
        vy: camera.y,
        t: -1e9,
        trail: [],
        moved: true,
        lift: false,
      };
    }
    return;
  }
  const d = drag;
  if (!d) return;
  if (d.move) {
    if (lost) {
      drag = null;
      cancelAnimationFrame(raf);
      return ui.setState({ lift: null });
    }
    d.x = e.clientX;
    d.y = e.clientY;
    follow(d, d.move);
    drop(d, d.move);
    if (!d.moved && d.was !== undefined) {
      select(d.was);
      on.tap(d.move.id);
    }
    return; // a slow tap is still a tap
  }
  drag = null;
  if (d.grip) {
    const { p } = d.grip;
    if (!d.moved) return lost ? undefined : tapGrip(d.grip);
    return dropGrip(d.grip, { x: p.x + (d.x - d.px) / camera.z, y: p.y + (d.y - d.py) / camera.z });
  }
  if (d.around) return endBox(lost ? d.around.before : undefined);
  if (d.size) {
    const { key } = d.size;
    if (d.moved) change((b) => reflow(b, d.id!), key);
    return;
  }
  if (lost || d.mode === 'dot' || d.mode === 'area') return;
  if (d.mode === 'pan') {
    if (performance.now() - d.t > 260 || Math.hypot(d.x - d.px, d.y - d.py) > TAP) return coast(d.trail);
    camera.x = d.vx;
    camera.y = d.vy;
    camera.draw(); // a short wobble was meant as a tap
  }
  const p = toWorld(d.px, d.py);
  switch (now().task?.name) {
    case 'shape':
      return tapHold(d.hold, p);
    case 'arrow':
      return on.drawTo(p);
    case 'pick':
      return d.id ? togglePick(d.id) : pick(new Set());
    case 'link':
      return on.linkTo(d.id, p);
  }
  if (d.id && d.fold) return foldTap(d.id);
  if (d.id && d.ref) return on.tapRef(d.id, d.ref);
  if (d.id) return on.tap(d.id);
  if (d.link) return on.tapLink(d.link);
  const at = Date.now(),
    twice = at - lastTap.t < 380 && Math.hypot(d.x - lastTap.x, d.y - lastTap.y) < 36;
  lastTap = twice ? { t: 0, x: 0, y: 0 } : { t: at, x: d.x, y: d.y };
  if (twice) on.create(p);
  else on.clear(p);
}
// Cancel the late click a touch produces, or it lands on a panel that just opened. The listener sits on the touched element
// because a redraw may detach it before touchend. Do not cancel touchstart: browsers then deliver every move a frame late.
const noClick = (e: Event) => {
  if (e.cancelable) e.preventDefault();
};
function wheel(e: WheelEvent) {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) return camera.zoom(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
  camera.move(-e.deltaX, -e.deltaY);
}
/** Starts listening. These are the browser's own events, not React's, because some of them must be cancelled. */
export function attach(el: HTMLElement, handlers: Handlers) {
  stage = el;
  on = handlers;
  const end = new AbortController(),
    { signal } = end,
    active = { signal, passive: false };
  el.addEventListener('pointerdown', down, { signal });
  el.addEventListener('pointermove', move, { signal });
  el.addEventListener('pointerup', up, { signal });
  el.addEventListener('pointercancel', up, { signal });
  el.addEventListener(
    'touchend',
    (e) => !(e.target as Element).closest('#toast,#detail,#legend') && noClick(e),
    active,
  );
  // Without this the browser thinks a flick is still scrolling and swallows the next tap, wherever it lands.
  el.addEventListener('touchmove', noClick, active);
  el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  el.addEventListener('wheel', wheel, active);
  addEventListener('blur', reset, { signal });
  document.addEventListener('visibilitychange', () => document.hidden && reset(), { signal });
  return () => {
    end.abort();
    reset();
  };
}
