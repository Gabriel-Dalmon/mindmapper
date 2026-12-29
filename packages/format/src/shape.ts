// Shapes drawn with dots. Pure geometry: a closed line through dots, whose sides may be bent.
// Kept as thousandths of the block's own size, so a shape stretches with its block; everything here works in any unit.
import type { Box, Dot, Point, Spot } from './types.ts';

export const UNIT = 1000,
  MOST = 200;
type Side = [Spot, Spot, Spot, Spot];
const plus = (p: Spot, d: Point): Spot => ({ x: p.x + d[0], y: p.y + d[1] }),
  minus = (a: Spot, b: Spot): Point => [a.x - b.x, a.y - b.y],
  next = (dots: Dot[], i: number) => (i + 1) % dots.length;
const isBent = (dots: Dot[], i: number) => !!(dots[i].out || dots[next(dots, i)].in);
/** The side after dot `i`: its two ends with the points that pull at it. */
function side(dots: Dot[], i: number): Side {
  const a = dots[i],
    b = dots[next(dots, i)],
    third = (p: Spot, q: Spot): Spot => ({ x: p.x + (q.x - p.x) / 3, y: p.y + (q.y - p.y) / 3 });
  if (!isBent(dots, i)) return [a, third(a, b), third(b, a), b];
  return [a, plus(a, a.out ?? [0, 0]), plus(b, b.in ?? [0, 0]), b];
}
const along = ([a, b, c, d]: Side, t: number): Spot => {
  const u = 1 - t,
    f = (k: 'x' | 'y') => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
  return { x: f('x'), y: f('y') };
};
/** The middle of the side after dot `i`. */
export const middleOf = (dots: Dot[], i: number) => along(side(dots, i), 0.5);

export function stretch(dots: Dot[], sx: number, sy: number, dx = 0, dy = 0): Dot[] {
  const pull = (p?: Point): Point | undefined => p && [p[0] * sx, p[1] * sy];
  return dots.map((d) => {
    const out: Dot = { x: d.x * sx + dx, y: d.y * sy + dy };
    if (d.in) out.in = pull(d.in);
    if (d.out) out.out = pull(d.out);
    if (d.soft) out.soft = true;
    return out;
  });
}
/** As an SVG path. `closed` false leaves the last side out, for a shape still being drawn. */
export function pathThrough(dots: Dot[], closed = true) {
  if (!dots.length) return '';
  const n = (v: number) => Math.round(v * 100) / 100,
    at = (p: Spot) => `${n(p.x)} ${n(p.y)}`;
  let d = 'M' + at(dots[0]);
  for (let i = 0; i < dots.length - (closed ? 0 : 1); i++) {
    const [, b, c, e] = side(dots, i);
    d += isBent(dots, i) ? `C${at(b)} ${at(c)} ${at(e)}` : 'L' + at(e);
  }
  return closed ? d + 'Z' : d;
}
/** The shape of a block, `w` by `h`. */
export const shapePath = (dots: Dot[], w: number, h: number, x = 0, y = 0) =>
  pathThrough(stretch(dots, w / UNIT, h / UNIT, x, y));
/** The outline as straight pieces, short enough to pass for curves. */
export function outline(dots: Dot[], closed = true): Point[] {
  const out: Point[] = [];
  dots.forEach((d, i) => {
    out.push([d.x, d.y]);
    if (!isBent(dots, i) || (!closed && i === dots.length - 1)) return;
    const s = side(dots, i);
    for (let k = 1; k < 12; k++) {
      const p = along(s, k / 12);
      out.push([p.x, p.y]);
    }
  });
  return out;
}
export function around(poly: Point[]): Box {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
/** Splits dots drawn anywhere into where they stand and the shape itself. */
export function framed(dots: Dot[]): { box: Box; shape: Dot[] } {
  const at = around(outline(dots)),
    box = { ...at, w: Math.max(at.w, 1), h: Math.max(at.h, 1) };
  const sx = UNIT / box.w,
    sy = UNIT / box.h;
  return { box, shape: cleanShape(stretch(dots, sx, sy, -box.x * sx, -box.y * sy))! };
}

/* Editing: each gives back new dots */
const patch = (dots: Dot[], i: number, d: Partial<Dot>) => dots.map((o, k) => (k === i ? { ...o, ...d } : o));
/** Keeps the line through a round dot smooth: the other pull turns with the one that was moved. */
function align(dots: Dot[], i: number, moved: 'in' | 'out') {
  const d = dots[i],
    other = moved === 'in' ? 'out' : 'in',
    [x, y] = d[moved] ?? [0, 0],
    long = Math.hypot(x, y);
  if (!d.soft || long < 1e-6) return dots;
  const k = Math.hypot(...(d[other] ?? [0, 0])) / long;
  return patch(dots, i, { [other]: [-x * k, -y * k] });
}
export const moveDot = (dots: Dot[], i: number, to: Spot) => patch(dots, i, { x: to.x, y: to.y });
export const movePull = (dots: Dot[], i: number, which: 'in' | 'out', to: Spot) =>
  align(patch(dots, i, { [which]: minus(to, dots[i]) }), i, which);
/** Bends the side after dot `i` so that its middle comes to `to`. */
export function bend(dots: Dot[], i: number, to: Spot) {
  const s = side(dots, i),
    m = along(s, 0.5),
    d: Point = [((to.x - m.x) * 4) / 3, ((to.y - m.y) * 4) / 3],
    j = next(dots, i);
  const out = patch(patch(dots, i, { out: minus(plus(s[1], d), dots[i]) }), j, {
    in: minus(plus(s[2], d), dots[j]),
  });
  return align(align(out, i, 'out'), j, 'in');
}
/** A new dot in the middle of the side after dot `i`; the line stays as it is. */
export function split(dots: Dot[], i: number): Dot[] {
  const [a, b, c, d] = side(dots, i),
    half = (p: Spot, q: Spot): Spot => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }),
    j = next(dots, i);
  if (!isBent(dots, i)) return dots.toSpliced(i + 1, 0, half(a, d));
  const ab = half(a, b),
    bc = half(b, c),
    cd = half(c, d),
    l = half(ab, bc),
    r = half(bc, cd),
    m = half(l, r);
  return patch(patch(dots, i, { out: minus(ab, dots[i]) }), j, { in: minus(cd, dots[j]) }).toSpliced(i + 1, 0, {
    ...m,
    in: minus(l, m),
    out: minus(r, m),
    soft: true,
  });
}
/** Makes the line run smoothly through a dot. */
export function soften(dots: Dot[], i: number) {
  const d = dots[i],
    a = dots[(i + dots.length - 1) % dots.length],
    b = dots[next(dots, i)],
    [x, y] = minus(b, a),
    long = Math.hypot(x, y) || 1,
    pull = (to: Spot, sign: number): Point => {
      const k = (sign * 0.35 * Math.hypot(...minus(to, d))) / long;
      return [x * k, y * k];
    };
  return patch(dots, i, { in: pull(a, -1), out: pull(b, 1), soft: true });
}
export const sharpen = (dots: Dot[], i: number) => dots.map((d, k) => (k === i ? { x: d.x, y: d.y } : d));
/** A first shape to change from. */
export function oval(): Dot[] {
  const r = UNIT / 2,
    p = Math.round(r * 0.5523);
  return [
    { x: r, y: 0, in: [-p, 0], out: [p, 0], soft: true },
    { x: UNIT, y: r, in: [0, -p], out: [0, p], soft: true },
    { x: r, y: UNIT, in: [p, 0], out: [-p, 0], soft: true },
    { x: 0, y: r, in: [0, p], out: [0, -p], soft: true },
  ];
}

/* Reading and writing */
const num = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(-1e5, Math.min(1e5, v))) : null;
/** Unknown data in, a usable shape out, or undefined. */
export function cleanShape(raw: unknown): Dot[] | undefined {
  const list: unknown[] = typeof raw === 'string' ? readShape(raw) : Array.isArray(raw) ? raw.slice(0, MOST) : [],
    dots: Dot[] = [];
  for (const r of list as Partial<Dot>[]) {
    const x = num(r?.x),
      y = num(r?.y);
    if (x === null || y === null) return undefined;
    const d: Dot = { x, y };
    for (const k of ['in', 'out'] as const) {
      const p = r[k],
        a = num(p?.[0]),
        b = num(p?.[1]);
      if (a !== null && b !== null && (a || b)) d[k] = [a, b];
    }
    if (r.soft === true) d.soft = true;
    dots.push(d);
  }
  return dots.length > 2 ? dots : undefined;
}
/** On one line, for text: "x,y" for each dot, then what pulls at it on either side, and ~ when it is round. */
export const writeShape = (dots: Dot[]) =>
  dots
    .map(
      (d) => [[d.x, d.y], ...(d.in || d.out ? [d.in ?? [0, 0], d.out ?? [0, 0]] : [])].join(';') + (d.soft ? '~' : ''),
    )
    .join(' ');
function readShape(text: string): Dot[] {
  return text
    .trim()
    .split(/\s+/)
    .slice(0, MOST)
    .map((t) => {
      const [at, a, b] = t
        .replace('~', '')
        .split(';')
        .map((p) => p.split(',').map(Number) as Point);
      return { x: at[0], y: at[1], in: a, out: b, soft: t.endsWith('~') || undefined };
    });
}

/* Space inside */
export function contains(poly: Point[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
/** How many times a box of half-size `hw` by `hh` around (x, y) could grow before it meets the outline. */
function reach(poly: Point[], x: number, y: number, hw: number, hh: number) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = (poly[j][0] - x) / hw,
      ay = (poly[j][1] - y) / hh,
      dx = (poly[i][0] - x) / hw - ax,
      dy = (poly[i][1] - y) / hh - ay;
    // the larger of two distances along a line is least at an end, or where one is nought or both are equal
    for (const t of [0, 1, -ax / dx, -ay / dy, (ay - ax) / (dx - dy), -(ax + ay) / (dx + dy)])
      if (t >= 0 && t <= 1) best = Math.min(best, Math.max(Math.abs(ax + dx * t), Math.abs(ay + dy * t)));
  }
  return best;
}
export interface Room extends Spot {
  /** How many times the box fits there. Under 1 it sticks out. */
  t: number;
}
/** The best place in a shape for the middle of a box, clear of what is there already. */
export function room(poly: Point[], w: number, h: number, taken: Box[] = []): Room {
  const at = around(poly),
    hw = Math.max(1, w / 2),
    hh = Math.max(1, h / 2),
    cx = at.x + at.w / 2,
    cy = at.y + at.h / 2;
  let best: Room = { x: cx, y: cy, t: 0 },
    top = -Infinity;
  const look = (x: number, y: number) => {
    if (!contains(poly, x, y)) return;
    let t = reach(poly, x, y, hw, hh);
    for (const b of taken)
      t = Math.min(t, Math.max(Math.max(b.x - x, x - b.x - b.w, 0) / hw, Math.max(b.y - y, y - b.y - b.h, 0) / hh));
    // with room to spare, near the middle is better than in the widest corner
    const score = Math.min(t, 1.6) - (0.2 * Math.hypot(x - cx, y - cy)) / Math.hypot(at.w, at.h);
    if (score > top) {
      top = score;
      best = { x, y, t };
    }
  };
  const N = 13;
  look(cx, cy);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) look(at.x + ((i + 0.5) * at.w) / N, at.y + ((j + 0.5) * at.h) / N);
  for (let d = 0.5; d > 0.05; d /= 2) {
    const { x, y } = best;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) look(x + (i * d * at.w) / N, y + (j * d * at.h) / N);
  }
  return best;
}
export interface Fit {
  /** How much larger it is drawn than it is, and how far its corner moves. */
  k: number;
  dx: number;
  dy: number;
  /** The middle of its text, measured from the block's own corner. */
  text: Spot;
}
const MARGIN = 8,
  fits = new Map<string, Fit>();
/** Whether the boxes lie inside the outline, a little off its line. */
const holds = (poly: Point[], kids: Box[]) =>
  kids.every((b) => {
    const x = b.x + b.w / 2,
      y = b.y + b.h / 2;
    return contains(poly, x, y) && reach(poly, x, y, b.w / 2 + MARGIN, b.h / 2 + MARGIN) >= 1;
  });
/** Whether these fit as they lie, with room left for the text, so that `fitShape` leaves the shape as it is. */
export const fitsAsIs = (poly: Point[], text: { w: number; h: number }, kids: Box[]) =>
  holds(poly, kids) && room(poly, text.w, text.h, kids).t >= 1;
/**
 * How to draw a shape of `w` by `h` so that its text and what is inside fit. It never gets smaller than it is, and this
 * changes nothing on the board: with the contents gone it is drawn at its own size again.
 */
export function fitShape(dots: Dot[], w: number, h: number, text: { w: number; h: number }, kids: Box[]): Fit {
  const key = JSON.stringify([dots, w, h, text, kids]);
  let r = fits.get(key);
  if (!r) {
    if (fits.size > 800) fits.clear();
    fits.set(key, (r = work(dots, w, h, text, kids)));
  }
  return r;
}
function work(dots: Dot[], w: number, h: number, text: { w: number; h: number }, kids: Box[]): Fit {
  const own = outline(stretch(dots, w / UNIT, h / UNIT)),
    drawn = (k: number, dx: number, dy: number) => own.map(([x, y]): Point => [x * k + dx, y * k + dy]);
  if (!kids.length) {
    const at = room(own, text.w, text.h),
      k = Math.min(60, Math.max(1, 1 / Math.max(at.t, 1e-3))),
      dx = Math.round((w * (1 - k)) / 2),
      dy = Math.round((h * (1 - k)) / 2); // it grows from its middle
    return { k, dx, dy, text: { x: at.x * k + dx, y: at.y * k + dy } };
  }
  const all = around(
      kids.flatMap((b): Point[] => [
        [b.x, b.y],
        [b.x + b.w, b.y + b.h],
      ]),
    ),
    m = { x: all.x + all.w / 2, y: all.y + all.h / 2 },
    from = contains(own, m.x, m.y) ? m : room(own, all.w, all.h);
  let k = 1,
    dx = 0,
    dy = 0,
    poly = own;
  const grow = (by: number) => {
    k *= by;
    dx = Math.round(m.x - from.x * k);
    dy = Math.round(m.y - from.y * k);
    poly = drawn(k, dx, dy);
  };
  for (let i = 0; i < 150 && !holds(poly, kids); i++) grow(i ? 1.04 : 1);
  let at = room(poly, text.w, text.h, kids);
  for (let i = 0; i < 40 && text.w && at.t < 1; i++) {
    grow(1.06);
    at = room(poly, text.w, text.h, kids);
  }
  return { k, dx, dy, text: at };
}
/** How far from (x, y) in a direction the outline is met: the first time, or the last. */
export function meet(poly: Point[], x: number, y: number, dx: number, dy: number, last = true) {
  let best: number | null = null;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0] - x,
      ay = poly[j][1] - y,
      ex = poly[i][0] - poly[j][0],
      ey = poly[i][1] - poly[j][1],
      det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-9) continue;
    const t = (ex * ay - ey * ax) / det,
      u = (dx * ay - dy * ax) / det;
    if (t < 0 || u < 0 || u > 1) continue;
    if (best === null || (last ? t > best : t < best)) best = t;
  }
  return best;
}
