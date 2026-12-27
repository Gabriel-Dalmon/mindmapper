import type { Rect, RectMap, Spot, View } from './types';
import { $ } from './dom';
import { S, change, get, put } from './store';
import { layout, edges, bounds, reflow, find, must, within, PAD, hexOf, inkOn } from './layout';
const stage = $('stage'),
  world = $('world'),
  lines = $('lines'),
  NS = 'http://www.w3.org/2000/svg';
export const V: View = { root: null, x: 0, y: 0, z: 1, sel: null, link: null, linking: null };
/** What the map tells the app. */
export interface Handlers {
  enter(id: string): void;
  select(): void;
  tap(id: string): void;
  tapLink(id: string): void;
  clear(p: Spot): void;
  create(p: Spot): void;
  moved(id: string, into: string | null): void;
  linkTo(id: string | null, p: Spot): void;
}
/** Drawn elements remember what they last showed, so an unchanged one is never touched. */
type Drawn<E extends Element = HTMLElement> = E & { _sig?: string; _cls?: string; _css?: string; _d?: string };
type Lifted = Rect & { lift?: boolean };
/** One finger or the mouse, from down to up. */
interface Drag {
  mode: 'press' | 'pan' | 'move' | 'size';
  id: string | null;
  link?: string;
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
  move?: Move;
  size?: { w: number; h: number; key: string };
}
/** A block being carried. */
interface Move {
  id: string;
  dx: number;
  dy: number;
  start: Spot;
  /** The layout when it was picked up. */
  frozen: RectMap;
  /** The block it would be dropped into. */
  into: string | null;
  /** The block and everything inside it. */
  set: Set<string>;
}
const els = new Map<string, Drawn>(),
  labs = new Map<string, Drawn>(),
  paths = new Map<string, Drawn<SVGGElement>>();
let map: Map<string, Lifted> = new Map(),
  drag: Drag | null = null,
  on: Handlers,
  saveT: ReturnType<typeof setTimeout>;
export const init = (handlers: Handlers) => {
  on = handlers;
};
export const rects = () => map;
const viewKey = () => 'blockplan.view.' + S.board.id + (V.root ? '.' + V.root : ''); // each subgraph remembers its own view

// Drawn straight away: browsers already deliver finger moves once per frame, so waiting for the next one only adds lag.
const grid = $('grid');
let drawnZ = 0,
  frame: DOMRect | null = null;
const box = () => (frame ||= stage.getBoundingClientRect());
addEventListener('resize', () => (frame = null));
export function view() {
  world.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.z})`;
  let g = 24 * V.z;
  while (g < 14) g *= 2;
  if (drawnZ !== V.z) {
    drawnZ = V.z;
    grid.style.backgroundSize = `${g}px ${g}px`;
    stage.style.setProperty('--iz', String(Math.min(3, Math.max(0.6, 1 / V.z))));
  }
  grid.style.transform = `translate(${V.x % g}px,${V.y % g}px)`;
  clearTimeout(saveT);
  const key = viewKey();
  saveT = setTimeout(() => put(key, JSON.stringify([V.x, V.y, V.z])), 300);
}
const area = () => {
  // the part of the stage no panel covers
  const r = stage.getBoundingClientRect();
  if ($('sheet').hidden && !$('detail').hidden && r.width < 800) r.height -= 52; // the detail switch
  const s = $('sheet'),
    p = s.hidden ? null : s.getBoundingClientRect();
  if (p && innerWidth >= 800) return { y: 0, w: p.left - r.left, h: r.height };
  const y = p ? Math.min(r.height - 120, Math.max(0, p.bottom - r.top)) : 0;
  return { y, w: r.width, h: r.height - y };
};
export function fit() {
  const b = bounds(layout(S.board, V.root)),
    a = area();
  if (!b) {
    V.x = a.w / 2;
    V.y = a.y + a.h / 2;
    V.z = 1;
    return view();
  }
  V.z = Math.min(1.2, Math.max(0.12, Math.min((a.w - 32) / b.w, (a.h - 40) / b.h)));
  V.x = (a.w - b.w * V.z) / 2 - b.x * V.z;
  V.y = a.y + (a.h - b.h * V.z) / 2 - b.y * V.z;
  view();
}
export function restore() {
  try {
    const v = JSON.parse(get(viewKey()) ?? 'null');
    if (v?.length === 3 && v.every(Number.isFinite)) {
      [V.x, V.y, V.z] = v;
      return view();
    }
  } catch {}
  fit();
}
export function centre(id: string) {
  const r = map.get(id),
    a = area();
  if (!r) return;
  V.z = Math.min(1.2, Math.max(V.z, 0.75));
  if (r.w * V.z > a.w - 24) V.z = Math.max(0.3, (a.w - 24) / r.w);
  V.x = a.w / 2 - (r.x + r.w / 2) * V.z;
  V.y = a.y + (r.h * V.z > a.h - 24 ? 16 - r.y * V.z : a.h / 2 - (r.y + r.h / 2) * V.z);
  view();
}
// Middle of the whole board, for panels about to close; or of the part a panel leaves visible.
export const middle = (visible = false) => {
  const r = box();
  if (visible) {
    const a = area();
    return { x: (a.w / 2 - V.x) / V.z, y: (a.y + a.h / 2 - V.y) / V.z };
  }
  return { x: (r.width / 2 - V.x) / V.z, y: (r.height / 2 - V.y) / V.z };
};
const toWorld = (x: number, y: number) => {
  const r = box();
  return { x: (x - r.left - V.x) / V.z, y: (y - r.top - V.y) / V.z };
};

const mk = (cls: string, text: string[], top: number) => {
  const e = document.createElement('pre');
  e.className = cls;
  e.textContent = text.join('\n');
  e.style.top = top + 'px';
  return e;
};
export function render() {
  const board = S.board,
    moving = drag?.move;
  map = moving
    ? new Map(
        [...moving.frozen].map(([id, r]) => [
          id,
          moving.set.has(id) ? { ...r, x: r.x + moving.dx, y: r.y + moving.dy, lift: true } : r,
        ]),
      )
    : layout(board, V.root);
  const es = edges(board, map),
    related = new Set<string>();
  for (const e of es) if (V.sel && (e.a === V.sel || e.b === V.sel)) related.add(e.a).add(e.b);
  const seen = new Set<string>();
  for (const [id, r] of map) {
    if (!r.visible) continue;
    seen.add(id);
    let el = els.get(id);
    if (!el) {
      el = document.createElement('div');
      el.dataset.id = id;
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      world.append(el);
      els.set(id, el);
    }
    const sig =
      (moving && el._sig) ||
      JSON.stringify([
        r.mini,
        r.b.graph,
        r.title,
        r.kind,
        r.rows,
        r.note,
        r.marks,
        r.corner,
        r.open,
        r.box,
        V.sel === id,
      ]);
    if (el._sig !== sig) {
      el._sig = sig;
      el.replaceChildren(mk('t', r.title, 12));
      el.setAttribute(
        'aria-label',
        [
          r.b.title || 'Untitled',
          r.marks.includes('more') && 'has details',
          r.marks.includes('hidden') && 'has a hidden note',
        ]
          .filter(Boolean)
          .join(', '),
      );
      if (r.kind.length) el.append(mk('k', r.kind, r.kindY));
      if (r.rows.length) el.append(mk('f', r.rows, r.rowsY));
      if (r.note.length) el.append(mk('n', r.note, r.noteY));
      if (r.marks.length) {
        const m = document.createElement('div');
        m.className = 'marks ' + r.marks.join(' ');
        m.style.top = r.marksY + 'px';
        el.append(m);
      }
      if (r.mini) {
        const s = document.createElementNS(NS, 'svg');
        s.setAttribute('class', 'mini');
        s.style.cssText = `top:${r.mini.y}px;width:${r.w - 28}px;height:${r.mini.h + 1}px`;
        for (const m of r.mini.rects) {
          const q = document.createElementNS(NS, 'rect');
          for (const k of ['x', 'y'] as const) q.setAttribute(k, String(m[k] + 0.5));
          q.setAttribute('width', String(Math.max(1, m.w - 1)));
          q.setAttribute('height', String(Math.max(1, m.h - 1)));
          q.setAttribute('rx', '2');
          q.style.fill = hexOf(m.color);
          s.append(q);
        }
        el.append(s);
      }
      if (r.corner) {
        const f = document.createElement('div');
        f.className = 'fold';
        f.innerHTML =
          '<svg viewBox="0 0 24 24"><path d="' +
          (r.corner === 'enter' ? 'M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8' : 'm5 9 7 7 7-7') +
          '"/></svg>';
        el.append(f);
      }
      if (V.sel === id && r.open) {
        const s = document.createElement('div');
        s.className = 'size';
        el.append(s);
      }
      if (V.sel === id) {
        const g = document.createElement('div');
        g.className = 'grip';
        g.innerHTML =
          '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>';
        el.append(g);
      }
    }
    const cls = `b${r.box ? ' box' : ''}${r.b.graph ? ' graph' : ''}${r.corner === 'shut' ? ' shut' : ''}${V.sel === id ? ' sel' : related.has(id) ? ' near' : ''}${r.lift ? ' lift' : ''}${moving?.into === id ? ' drop' : ''}${pressed === el ? ' press' : ''}`;
    if (el._cls !== cls) el.className = el._cls = cls;
    const css = `--c:${hexOf(r.b.color)};--t:${inkOn(r.b.color)};width:${r.w}px;height:${r.h}px;transform:translate(${r.x}px,${r.y}px);z-index:${(r.box ? 1 + r.depth : 600) + (r.lift ? (r.box ? 400 : 100) : 0)}`;
    if (el._css !== css) el.style.cssText = el._css = css;
  }
  for (const [id, el] of els)
    if (!seen.has(id)) {
      el.remove();
      els.delete(id);
    }
  const live = new Set<string>(),
    labelled = new Set<string>();
  for (const e of es) {
    const id = e.link.id,
      hot = V.link === id || (V.sel && (e.a === V.sel || e.b === V.sel)),
      cls = hot ? 'on' : V.sel || V.link ? 'dim' : '';
    live.add(id);
    let g = paths.get(id);
    if (!g) {
      g = document.createElementNS(NS, 'g');
      for (const c of ['l', 'hit']) {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('class', c);
        p.dataset.link = id;
        g.append(p);
      }
      lines.append(g);
      paths.set(id, g);
    }
    if (g._d !== e.d) {
      g._d = e.d;
      for (const p of g.children) p.setAttribute('d', e.d);
    }
    if (g._cls !== cls) g.setAttribute('class', (g._cls = cls));
    if (!e.link.label) continue;
    labelled.add(id);
    let l = labs.get(id);
    if (!l) {
      l = document.createElement('div');
      l.dataset.link = id;
      world.append(l);
      labs.set(id, l);
    }
    const sig = [e.link.label, cls, e.x, e.y].join('|');
    if (l._sig === sig) continue;
    l._sig = sig;
    l.textContent = e.link.label;
    l.className = 'lab ' + cls;
    l.style.transform = `translate(${e.x}px,${e.y}px) translate(-50%,-50%)`;
  }
  for (const [id, el] of paths)
    if (!live.has(id)) {
      el.remove();
      paths.delete(id);
    }
  for (const [id, el] of labs)
    if (!labelled.has(id)) {
      el.remove();
      labs.delete(id);
    }
  $('empty').hidden = map.size > 0;
  $('empty').firstElementChild!.textContent = V.root ? 'An empty subgraph' : 'An empty board';
}

/* Gestures.
   Touch: one finger pans from anywhere, two zoom. A block moves by its handle, after a long press, or (small blocks) once selected.
   Mouse: any block drags. Every new first finger resets the state, so a lost finger-up can never jam the board. */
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
  pressed: Drawn | null = null;
const cancelHold = () => {
  clearTimeout(hold);
  hold = undefined;
};
const unpress = () => {
  if (pressed) {
    pressed.classList.remove('press');
    pressed._cls = '';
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
  if (was?.move) render();
  else if (was?.size && was.moved) change((b) => reflow(b, was.id!), was.size.key);
}
function grab(drag: Drag, id: string) {
  const frozen = layout(S.board, V.root);
  unpress();
  drag.mode = 'move';
  drag.id = id;
  drag.move = {
    id,
    dx: 0,
    dy: 0,
    start: toWorld(drag.px, drag.py),
    frozen,
    into: V.root,
    set: new Set([...frozen.keys()].filter((k) => within(S.board, k, id))),
  };
  navigator.vibrate?.(12);
  render();
  edge();
}
function target(drag: Drag, m: Move) {
  const p = toWorld(drag.x, drag.y);
  let best: Rect | null = null;
  for (const [id, r] of m.frozen)
    if (
      r.visible &&
      !m.set.has(id) &&
      p.x >= r.x &&
      p.x <= r.x + r.w &&
      p.y >= r.y &&
      p.y <= r.y + r.h &&
      (!best || r.depth > best.depth)
    )
      best = r;
  if (!best) {
    dwell = null;
    return V.root;
  }
  if (best.box) {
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
  if (!drag?.move) return;
  const r = box(),
    s = (v: number, lo: number, hi: number) => (v < lo + 36 ? 7 : v > hi - 36 ? -7 : 0);
  if (drag.moved) {
    const ex = s(drag.x, r.left, r.right),
      ey = s(drag.y, r.top, r.bottom);
    if (ex || ey) {
      V.x += ex;
      V.y += ey;
      view();
    }
  }
  follow(drag, drag.move);
  raf = requestAnimationFrame(edge);
}
function follow(drag: Drag, m: Move) {
  const p = toWorld(drag.x, drag.y),
    dx = p.x - m.start.x,
    dy = p.y - m.start.y,
    into = drag.moved ? target(drag, m) : V.root;
  if (dx !== m.dx || dy !== m.dy || into !== m.into) {
    Object.assign(m, { dx, dy, into });
    render();
  }
}
function drop(was: Drag, { id, into, frozen, start }: Move) {
  const r = frozen.get(id)!,
    p = toWorld(was.x, was.y),
    dx = p.x - start.x,
    dy = p.y - start.y;
  drag = null;
  cancelAnimationFrame(raf);
  dwell = null;
  if (!was.moved) return render();
  const before = must(S.board, id).parent;
  change((b) => {
    const it = must(b, id),
      to = into && frozen.get(into);
    it.parent = into || null;
    if (!to) {
      it.x = r.x + dx;
      it.y = r.y + dy;
    } else if (to.box) {
      it.x = r.x + dx - to.x - PAD;
      it.y = r.y + dy - to.y - to.head;
    } else {
      const ks = b.blocks.filter((k) => k.parent === into && k !== it);
      it.x = 0;
      it.y = ks.length ? Math.max(...ks.map((k) => k.y + frozen.get(k.id)!.h)) + PAD : 0;
    }
    it.x = Math.round(it.x);
    it.y = Math.round(it.y);
    reflow(b, id);
  });
  render();
  if ((into || null) !== (before || null)) on.moved(id, into);
}
const startPinch = () => {
  const [a, b] = [...pts.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
stage.addEventListener('pointerdown', (e) => {
  const at = e.target as Element;
  if (at.closest('#toast,#detail') || e.button > 1) return;
  if (e.isPrimary) reset(); // a first finger means no other is down, whatever we were told
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {}
  if (e.pointerType === 'touch') at.addEventListener('touchend', noClick, { once: true, passive: false });
  frame = null;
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
  const el = at.closest<Drawn>('[data-id]'),
    id = el?.dataset.id || null,
    r = map.get(id ?? ''),
    mouse = e.pointerType === 'mouse',
    fold = !!at.closest('.fold');
  drag = {
    mode: 'press',
    id,
    link: at.closest<HTMLElement>('[data-link]')?.dataset.link,
    fold,
    px: e.clientX,
    py: e.clientY,
    x: e.clientX,
    y: e.clientY,
    vx: V.x,
    vy: V.y,
    t: performance.now(),
    trail: [],
    moved: false,
    lift: !!id && !fold && !V.linking && (mouse || !!at.closest('.grip') || (V.sel === id && !r?.box)),
  };
  if (r && at.closest('.size')) {
    drag.mode = 'size';
    drag.size = { w: r.w, h: r.h, key: 'size' + Date.now() };
    return;
  }
  if (el) {
    pressed = el;
    el.classList.add('press');
  } // answer the finger at once
  // Long press lifts small blocks only: resting a thumb on a big one is nearly always the start of a pan.
  if (id && !mouse && !V.linking && !fold && !r?.box)
    hold = setTimeout(() => {
      if (drag?.mode === 'press') {
        drag.was = V.sel;
        V.sel = id;
        V.link = null;
        grab(drag, id);
        on.select();
      }
    }, 420);
});
stage.addEventListener('pointermove', (e) => {
  const old = pts.get(e.pointerId);
  if (!old) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    if (pts.size < 2) return;
    const n = startPinch();
    V.x += n.x - pinch.x;
    V.y += n.y - pinch.y;
    zoom(n.d / pinch.d, n.x, n.y);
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
  if (drag.mode === 'press' && first) {
    unpress();
    if (drag.lift && drag.id) {
      V.sel = drag.id;
      V.link = null;
      grab(drag, drag.id);
      on.select();
    } else {
      drag.mode = 'pan';
      V.x += drag.x - drag.px;
      V.y += drag.y - drag.py;
      view();
      return;
    }
  }
  if (drag.mode === 'pan') {
    V.x += e.clientX - old.x;
    V.y += e.clientY - old.y;
    drag.trail.push([performance.now(), e.clientX, e.clientY]);
    if (drag.trail.length > 6) drag.trail.shift();
    view();
  }
  if (drag.move) return follow(drag, drag.move);
  if (drag.size) {
    const d = drag,
      from = drag.size;
    change((b) => {
      const it = must(b, d.id!);
      it.w = Math.max(96, Math.round(from.w + (d.x - d.px) / V.z));
      it.h = Math.max(48, Math.round(from.h + (d.y - d.py) / V.z));
    }, from.key);
    S.at = Date.now();
  }
});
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
    V.x += vx * dt;
    V.y += vy * dt;
    const k = Math.exp(-dt / 180);
    vx *= k;
    vy *= k;
    view();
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
        vx: V.x,
        vy: V.y,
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
      return render();
    }
    d.x = e.clientX;
    d.y = e.clientY;
    drop(d, d.move);
    if (!d.moved && d.was !== undefined) {
      V.sel = d.was;
      on.tap(d.move.id);
    }
    return; // a slow tap is still a tap
  }
  drag = null;
  if (d.size) {
    const { key } = d.size;
    if (d.moved) change((b) => reflow(b, d.id!), key);
    return render();
  }
  if (lost) return;
  if (d.mode === 'pan') {
    if (performance.now() - d.t > 260 || Math.hypot(d.x - d.px, d.y - d.py) > TAP) return coast(d.trail);
    V.x = d.vx;
    V.y = d.vy;
    view(); // a short wobble was meant as a tap
  }
  const p = toWorld(d.px, d.py);
  if (V.linking) return on.linkTo(d.id, p);
  if (d.id && d.fold) return foldTap(d.id);
  if (d.id) return on.tap(d.id);
  if (d.link) return on.tapLink(d.link);
  const now = Date.now(),
    twice = now - lastTap.t < 380 && Math.hypot(d.x - lastTap.x, d.y - lastTap.y) < 36;
  lastTap = twice ? { t: 0, x: 0, y: 0 } : { t: now, x: d.x, y: d.y };
  if (twice) on.create(p);
  else on.clear(p);
}
stage.addEventListener('pointerup', up);
stage.addEventListener('pointercancel', up);
addEventListener('blur', reset);
document.addEventListener('visibilitychange', () => document.hidden && reset());
// Cancel the late click a touch produces, or it lands on a panel that just opened. The listener sits on the touched element
// because a redraw may detach it before touchend. Do not cancel touchstart: browsers then deliver every move a frame late.
const noClick = (e: Event) => {
  if (e.cancelable) e.preventDefault();
};
stage.addEventListener(
  'touchend',
  (e) => {
    if (!(e.target as Element).closest('#toast,#detail')) noClick(e);
  },
  { passive: false },
);
// Without this the browser thinks a flick is still scrolling and swallows the next tap, wherever it lands.
stage.addEventListener('touchmove', noClick, { passive: false });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
export function zoom(k: number, cx: number, cy: number) {
  const r = box(),
    z = Math.min(3, Math.max(0.12, V.z * k)),
    x = cx - r.left,
    y = cy - r.top;
  V.x = x - ((x - V.x) * z) / V.z;
  V.y = y - ((y - V.y) * z) / V.z;
  V.z = z;
  view();
}
stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
    else {
      V.x -= e.deltaX;
      V.y -= e.deltaY;
      view();
    }
  },
  { passive: false },
);
