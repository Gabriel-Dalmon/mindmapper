// Drawing the shape of a block. While it goes on, the dots live here, where they stand on the canvas; the board changes
// once, at the end.
import { kidsOf, layout, must, ownSize, randomColor, reflow, areaOf } from '../core/layout';
import {
  bend,
  framed,
  middleOf,
  moveDot,
  movePull,
  MOST,
  oval,
  sharpen,
  soften,
  split,
  stretch,
  UNIT,
} from '../core/shape';
import { change, newId, S } from '../core/store';
import type { Block, Board, Box, Dot, Rect, Spot } from '../core/types';
import { camera, centre, fit, scene } from '../map/camera';
import { blank, editBlock, select, toast } from './actions';
import { themed } from '../core/theme';
import { ui, type Shaping } from './ui';

const now = ui.getState,
  set = ui.setState;
/** Where the contents of a block, or of the canvas, are measured from. */
const origin = (parent: string | null): Spot => {
  const r = parent !== now().root ? scene().get(parent ?? '') : undefined;
  return r ? { x: r.x + r.ox, y: r.y + r.oy } : { x: 0, y: 0 };
};
/** Where a shape is without what its contents add to it. */
const ownBox = (r: Rect): Box => ({ x: r.x - r.sx, y: r.y - r.sy, ...ownSize(r.b) });

/** Draws a new block, or another shape for the block `id`. */
export function startDraw(id: string | null, parent = now().root) {
  const color = id ? must(themed(S.board), id).color : randomColor(S.board.blocks);
  set({
    shaping: { id, parent, color, dots: [], closed: false, at: null, past: [] },
    panel: null,
    linking: null,
    toast: null,
  });
  if (id) centre(id);
}
/** Changes the shape a block has. */
export function startAdjust(id: string) {
  const r = scene().get(id);
  if (!r?.b.shape) return;
  const { x, y, w, h } = ownBox(r),
    { color, parent, shape } = r.b;
  set({
    shaping: { id, parent, color, dots: stretch(shape, w / UNIT, h / UNIT, x, y), closed: true, at: null, past: [] },
    panel: null,
    linking: null,
    toast: null,
  });
  centre(id);
}
/** One step, which Undo takes back. */
function step(patch: Partial<Shaping>) {
  const { shaping: s } = now();
  if (s) set({ shaping: { ...s, past: [...s.past, { dots: s.dots, closed: s.closed }].slice(-100), ...patch } });
}
export function undoDot() {
  const { shaping: s } = now(),
    was = s?.past.at(-1);
  if (s && was) set({ shaping: { ...s, ...was, at: null, past: s.past.slice(0, -1) } });
}
/** Leaves without changing the board. What was drawn can be brought back for a moment. */
export function cancelShape() {
  const { shaping } = now();
  set({ shaping: null });
  if (shaping?.past.length)
    toast('Drawing left out', 'Bring back', () => S.board.id === now().board && set({ shaping, panel: null }));
}

/** What a finger can take hold of. `i` is a dot, or the dot a side starts from. */
export interface Hold {
  what: 'dot' | 'side' | 'in' | 'out';
  i: number;
  p: Spot;
}
export function holds({ dots, closed, at }: Shaping): Hold[] {
  const all: Hold[] = dots.map((p, i) => ({ what: 'dot', i, p }));
  if (!closed) return all;
  const d = at === null ? undefined : dots[at];
  for (const what of ['in', 'out'] as const) {
    const pull = d?.[what];
    if (pull) all.push({ what, i: at!, p: { x: d.x + pull[0], y: d.y + pull[1] } });
  }
  return [...all, ...dots.map((_, i): Hold => ({ what: 'side', i, p: middleOf(dots, i) }))];
}
/** What is under a finger. Dots win over what is drawn smaller. */
export function holdAt(p: Spot): Hold | undefined {
  const { shaping } = now();
  if (!shaping) return;
  let best: Hold | undefined,
    least = 26;
  for (const h of holds(shaping)) {
    const far = Math.hypot(h.p.x - p.x, h.p.y - p.y) * camera.z + (h.what === 'side' ? 6 : 0);
    if (far < least) {
      least = far;
      best = h;
    }
  }
  return best;
}
/** A finger starts to move something: from here on it is one step. */
export const takeHold = (h: Hold) => step(h.what === 'dot' ? { at: h.i } : {});
export function moveHold({ what, i }: Hold, to: Spot) {
  const { shaping: s } = now();
  if (!s?.dots[i]) return;
  const dots =
    what === 'dot' ? moveDot(s.dots, i, to) : what === 'side' ? bend(s.dots, i, to) : movePull(s.dots, i, what, to);
  set({ shaping: { ...s, dots } });
}
/** A tap: places a dot while drawing; afterwards it picks one, or adds one in the middle of a side. */
export function tapHold(h: Hold | undefined, p: Spot) {
  const { shaping: s } = now();
  if (!s) return;
  if (!s.closed) {
    if (h?.i === 0 && s.dots.length > 2) return closeShape();
    if (h) return;
    if (s.dots.length >= MOST) return toast('That is as many dots as a shape can have');
    return step({ dots: [...s.dots, { x: p.x, y: p.y }] });
  }
  if (h?.what === 'side') {
    if (s.dots.length < MOST) step({ dots: split(s.dots, h.i), at: h.i + 1 });
  } else if (h?.what === 'dot') set({ shaping: { ...s, at: s.at === h.i ? null : h.i } });
  else if (!h) set({ shaping: { ...s, at: null } });
}
export function closeShape() {
  const { shaping: s } = now();
  if (!s || s.dots.length < 3) return toast('Tap the map to place at least three dots');
  step({ closed: true, at: null });
}
/** Whether the chosen dot, or without one every dot, is round. */
export const isSoft = ({ dots, at }: Shaping) => (at === null ? dots.every((d) => d.soft) : !!dots[at]?.soft);
export function toggleSoft() {
  const { shaping: s } = now();
  if (!s) return;
  const turn = isSoft(s) ? sharpen : soften;
  step({ dots: s.at === null ? s.dots.reduce((d: Dot[], _, i) => turn(d, i), s.dots) : turn(s.dots, s.at) });
}
export function removeDot() {
  const { shaping: s } = now();
  if (!s || s.at === null) return;
  if (s.dots.length < 4) return toast('A shape needs at least three dots');
  step({ dots: s.dots.toSpliced(s.at, 1), at: null });
}

/** Gives a block its outline, or a card's with null, and leaves what is inside where it stands on the map. */
function reshape(b: Board, it: Block, dots: Dot[] | null, from: Spot, was?: Rect) {
  const map = layout(b, now().root),
    kids = it.graph ? [] : kidsOf(b, it.id).map((k) => ({ k, r: map.get(k.id)! })),
    stood = kids.map(({ r }) => ({ x: r.x - r.sx, y: r.y - r.sy }));
  let at: Spot;
  if (dots) {
    const { box, shape } = framed(dots);
    Object.assign(it, { shape, w: Math.round(box.w), h: Math.round(box.h) });
    at = { x: Math.round(box.x), y: Math.round(box.y) };
  } else {
    delete it.shape;
    delete it.area;
    delete it.w;
    delete it.h;
    at = { x: Math.round(was!.x), y: Math.round(was!.y) };
  }
  it.x = Math.round(at.x - from.x);
  it.y = Math.round(at.y - from.y);
  if (kids.length) {
    const r = layout(b, now().root).get(it.id)!,
      inner = dots ? at : { x: at.x + r.ox, y: at.y + r.oy };
    kids.forEach(({ k }, i) => {
      k.x = Math.round(stood[i].x - inner.x);
      k.y = Math.round(stood[i].y - inner.y);
    });
    for (const { k } of kids) reflow(b, k.id);
  }
  reflow(b, it.id);
}
export function finishShape() {
  const { shaping: s } = now();
  if (!s) return;
  if (!s.closed) return closeShape();
  const id = s.id ?? newId(S.board),
    from = origin(s.parent);
  set({ shaping: null });
  change((b) => {
    if (!s.id) b.blocks.push(blank(id, { color: s.color, parent: s.parent }));
    if (s.parent) must(b, s.parent).open = true;
    reshape(b, must(b, id), s.dots, from);
  });
  select(id);
  if (!s.id) editBlock(id, true);
}
/** The two outlines that need no drawing. */
export function setOutline(id: string, as: 'card' | 'oval') {
  const r = scene().get(id);
  if (!r) return;
  const from = origin(r.b.parent),
    w = Math.max(r.w, 160),
    h = Math.max(r.h, 110),
    { x, y } = r;
  change((b) => reshape(b, must(b, id), as === 'oval' ? stretch(oval(), w / UNIT, h / UNIT, x, y) : null, from, r));
  centre(id);
}

/* The shape around the contents of a subgraph */
export type Corner = 'nw' | 'ne' | 'sw' | 'se';
/** Scales it from the corner across, which stays where it is. The contents do not move. */
export function scaleArea(from: Box, corner: Corner, by: Spot, key: string) {
  const { root } = now(),
    left = corner.endsWith('w'),
    up = corner.startsWith('n'),
    dx = left ? -by.x : by.x,
    dy = up ? -by.y : by.y,
    k = 1 + (dx * from.w + dy * from.h) / (from.w ** 2 + from.h ** 2),
    w = Math.max(80, from.w * k),
    h = (w * from.h) / from.w;
  change((b) => {
    must(b, root!).area = {
      x: Math.round(left ? from.x + from.w - w : from.x),
      y: Math.round(up ? from.y + from.h - h : from.y),
      w: Math.round(w),
    };
  }, key);
}
export const area = () => areaOf(S.board, now().root, scene());
/** Lets it lie close around the contents again. */
export function freeArea(id: string) {
  change((b) => {
    delete must(b, id).area;
  });
  if (now().root === id) fit();
}
