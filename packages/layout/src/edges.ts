// The lines of links: where they run between blocks, their arrow heads and labels.
import {
  type Box,
  type Dot,
  type Drawable,
  type Link,
  type Point,
  type Spot,
  bendsAt,
  canvasOf,
  dotsOf,
  isLoose,
  around,
  meet,
  outline,
  pathThrough,
} from '@mindmapper/format';
import type { Edge, Rect, RectMap } from './types.ts';
import { Taken } from './taken.ts';
import { FONT, widthOf } from './text.ts';
import { bounds, union } from './layout.ts';

/** Where lines to a block aim: its middle, or for a shape its text, which is always inside. */
const aim = ({ x, y, w, h, face: f }: Rect): Point =>
  f ? [x + f.x + f.w / 2, y + f.y + f.h / 2] : [x + w / 2, y + h / 2];
/** The outline of a shape from a point inside it, in one direction; the point itself when it is not met. */
const rim = (r: Rect, x: number, y: number, dx: number, dy: number, last = true): Point => {
  const t = meet(r.poly!, x - r.x, y - r.y, dx, dy, last) ?? 0;
  return [x + dx * t, y + dy * t];
};
const clip = (r: Rect, tx: number, ty: number): Point => {
  const [cx, cy] = aim(r),
    dx = tx - cx,
    dy = ty - cy;
  if (r.poly) return rim(r, cx, cy, dx, dy);
  const s = Math.min(r.w / 2 / (Math.abs(dx) || 1e-6), r.h / 2 / (Math.abs(dy) || 1e-6), 1);
  return [cx + dx * s, cy + dy * s];
};
// Where a line shifted sideways from the middle of a block crosses its edge, so parallel links still touch both blocks.
const leave = (r: Rect, ox: number, oy: number, t: number): Point => {
  if (r.poly) {
    const [x, y] = aim(r);
    return rim(r, x + ox, y + oy, Math.cos(t), Math.sin(t));
  }
  const hw = r.w / 2,
    hh = r.h / 2,
    x = Math.max(6 - hw, Math.min(hw - 6, ox)),
    y = Math.max(6 - hh, Math.min(hh - 6, oy)),
    dx = Math.cos(t),
    dy = Math.sin(t);
  const s = Math.min(
    Math.abs(dx) < 1e-6 ? Infinity : ((dx > 0 ? hw : -hw) - x) / dx,
    Math.abs(dy) < 1e-6 ? Infinity : ((dy > 0 ? hh : -hh) - y) / dy,
  );
  return [r.x + hw + x + dx * s, r.y + hh + y + dy * s];
};
/** How far a point lies from the outline of a block. */
function offEdge(r: Rect, x: number, y: number) {
  if (r.poly) {
    let best = Infinity;
    r.poly.forEach(([ax, ay], i) => {
      const [bx, by] = r.poly![(i + 1) % r.poly!.length],
        dx = bx - ax,
        dy = by - ay,
        px = x - r.x - ax,
        py = y - r.y - ay,
        t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - t * dx, py - t * dy));
    });
    return best;
  }
  const dx = Math.abs(x - r.x - r.w / 2) - r.w / 2,
    dy = Math.abs(y - r.y - r.h / 2) - r.h / 2;
  return dx < 0 && dy < 0 ? -Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}
const headOf = (w: number) => Math.max(12, 5 + 2.4 * w);
/** The room between a block and the arrow head that points at it. */
const TIP = 6;
/** Where a line with an arrow head stops, short of the block it points at. On a short line it gives up less. */
function shortOf(r: Rect, [x, y]: Point, [fx, fy]: Point, w: number): Point {
  const long = Math.hypot(fx - x, fy - y);
  if (!long) return [x, y];
  // the head is drawn half its thickness past its point, as is the border of a shape
  const gap = TIP + w / 2 + (r.poly ? (r.b.border?.width ?? 0) / 2 : 0),
    most = Math.min(long / 3, gap * 3, Math.max(0, long - headOf(w))),
    dx = (fx - x) / long,
    dy = (fy - y) / long;
  let t = 0;
  for (let i = 0; i < 24 && t < most; i++) {
    const left = gap - offEdge(r, x + dx * t, y + dy * t);
    if (left < 0.05) break;
    t += left;
  }
  t = Math.min(t, most);
  return [x + dx * t, y + dy * t];
}
export const head = (x: number, y: number, a: number, w: number) => {
  const n = headOf(w);
  return `M${x - n * Math.cos(a - 0.5)} ${y - n * Math.sin(a - 0.5)}L${x} ${y}L${x - n * Math.cos(a + 0.5)} ${y - n * Math.sin(a + 0.5)}`;
};
/** The point a part `f` of the way along a line. */
function part(line: Point[], f: number): Spot {
  const long = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  let left = f * long.reduce((a, b) => a + b, 0);
  for (let i = 0; i < long.length; i++) {
    if (left <= long[i] || i === long.length - 1) {
      const t = long[i] ? left / long[i] : 0,
        [a, b] = [line[i], line[i + 1]];
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
    }
    left -= long[i];
  }
  return { x: line[0][0], y: line[0][1] };
}

/** What a line was made of, and the points it runs through. */
interface Made {
  a?: Rect;
  b?: Rect;
  /** How many links between the same two come before it. */
  n: number;
  holds: boolean;
  held: boolean;
  line: Point[];
}
const made = new WeakMap<Edge, Made>();
/** The same as `within`, for blocks of a layout. */
function lies(map: RectMap, id: string, ancestor: string) {
  for (let r = map.get(id); r; r = map.get(r.b.parent ?? '')) if (r.b.id === ancestor) return true;
  return false;
}
/** Slides the label along its line to a place where it covers no block, and takes that place. */
function labelled({ label }: Link, line: Point[], taken: Taken): Spot {
  if (!label) return part(line, 0.5);
  const half = widthOf(label, FONT.k) / 2 + 11,
    tag = ({ x, y }: Spot): Box => ({ x: x - half, y: y - 12, w: 2 * half, h: 24 });
  let at: Spot | undefined;
  for (const f of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9]) {
    const spot = part(line, f);
    if (taken.free(tag(spot))) {
      at = spot;
      break;
    }
  }
  at ??= part(line, 0.5);
  taken.add(tag(at));
  return at;
}
/**
 * `root` is the canvas `map` was made for: links with a loose end show only on their own.
 * `wanted` leaves out the others, for when only some have moved.
 * `was` is what this gave before, for the same canvas: a link whose ends stayed where they were keeps its line.
 */
export function edges(
  board: Drawable,
  map: RectMap,
  root: string | null = null,
  wanted: (l: Link) => boolean = () => true,
  was: Edge[] = [],
): Edge[] {
  const shown = (id: string) => {
    let r = map.get(id);
    while (r && !r.visible) r = map.get(r.b.parent ?? '');
    return r;
  };
  const before = new Map(was.map((e) => [e.link, e])),
    count = new Map<string, number>(),
    out: Edge[] = [],
    taken = new Taken(); // by blocks, and by the labels placed so far
  for (const r of map.values())
    if (r.visible && (r.face || !r.box)) taken.add(r.face ? { ...r.face, x: r.x + r.face.x, y: r.y + r.face.y } : r);
  for (const link of board.links) {
    const a = shown(link.from),
      b = shown(link.to),
      w = link.width ?? 3;
    let p: Point,
      q: Point,
      frame: [Point, Point],
      via: Point[] = [],
      n = 0;
    if (a && b) {
      if (a === b) continue;
      // links between the same two lie side by side, so all of them count
      const key = [a.b.id, b.b.id].sort().join('|');
      n = count.get(key) || 0;
      count.set(key, n + 1);
    }
    if (!wanted(link)) continue;
    const holds = !!a && !!b && lies(map, b.b.id, a.b.id),
      held = !!a && !!b && lies(map, a.b.id, b.b.id);
    // an end tied to nothing lies on one canvas only
    if (!(a && b) && (!isLoose(link) || canvasOf(board, link) !== root)) continue;
    const old = before.get(link),
      by = old && made.get(old);
    if (old && by && by.a === a && by.b === b && by.n === n && by.holds === holds && by.held === held) {
      const at = labelled(link, by.line, taken),
        e = at.x === old.x && at.y === old.y ? old : { ...old, ...at };
      made.set(e, by);
      out.push(e);
      continue;
    }
    if (a && b) {
      // a block and what it holds are joined at the left
      const start = (r: Rect): Point => (r.poly ? rim(r, ...aim(r), -1, 0) : [r.x, r.y + r.h / 2]),
        wall = (r: Rect, [x, y]: Point): Point => (r.poly ? rim(r, x, y, -1, 0, false) : [r.x, y]);
      if (holds) {
        q = start(b);
        p = wall(a, q);
        frame = [p, q];
      } else if (held) {
        p = start(a);
        q = wall(b, p);
        frame = [p, q];
      } else frame = [aim(a), aim(b)];
      via = bendsAt(frame, link.via);
      if (!holds && !held) {
        p = clip(a, ...(via[0] ?? aim(b)));
        q = clip(b, ...(via.at(-1) ?? aim(a)));
      }
      p = p!;
      q = q!;
      if (!via.length) {
        const off = n ? Math.ceil(n / 2) * (n % 2 ? 26 : -26) : 0,
          t = Math.atan2(q[1] - p[1], q[0] - p[0]);
        // The offset follows a fixed direction so A-B and B-A separate rather than overlap.
        const flip = a.b.id > b.b.id ? -1 : 1,
          ox = -Math.sin(t) * off * flip,
          oy = Math.cos(t) * off * flip;
        if (off && !holds && !held) {
          p = leave(a, ox, oy, t);
          q = leave(b, ox, oy, t + Math.PI);
        } else {
          p = [p[0] + ox, p[1] + oy];
          q = [q[0] + ox, q[1] + oy];
        }
      }
    } else {
      const at = (r: Rect | undefined, free?: Spot): Point | null => (r ? aim(r) : free ? [free.x, free.y] : null),
        A = at(a, link.start),
        B = at(b, link.end);
      if (!A || !B) continue;
      frame = [A, B];
      via = bendsAt(frame, link.via);
      p = a ? clip(a, ...(via[0] ?? B)) : A;
      q = b ? clip(b, ...(via.at(-1) ?? A)) : B;
    }
    // a plain end touches its block
    const P = p,
      Q = q;
    if (b && link.dir !== '--') q = shortOf(b, Q, via.at(-1) ?? P, w);
    if (a && link.dir === '<->') p = shortOf(a, P, via[0] ?? Q, w);
    const dots = dotsOf(link, frame, p, q);
    // where a line comes from as it reaches its end
    const turn = (end: Dot, last: Dot, pull?: Point) =>
        Math.atan2(end.y - last.y - (pull?.[1] ?? 0), end.x - last.x - (pull?.[0] ?? 0)),
      last = dots.length - 1,
      line = outline(dots, false);
    let tip = '';
    if (link.dir !== '--') tip += head(...q, turn(dots[last], dots[last - 1], dots[last - 1].out), w);
    if (link.dir === '<->') tip += head(...p, turn(dots[0], dots[1], dots[1].in), w);
    const e: Edge = {
      link,
      d: pathThrough(dots, false),
      tip,
      ...labelled(link, line, taken),
      a: a?.b.id ?? '',
      b: b?.b.id ?? '',
      dots,
      frame,
    };
    made.set(e, { a, b, n, holds, held, line });
    out.push(e);
  }
  return out;
}
/** A box the line surely stays in, quicker to know than the line itself: a curve never leaves its dots and their pulls. */
export const hullOf = ({ dots }: Edge): Box =>
  around(
    dots.flatMap(({ x, y, in: a = [0, 0], out: b = [0, 0] }): Point[] => [
      [x, y],
      [x + a[0], y + a[1]],
      [x + b[0], y + b[1]],
    ]),
  );
/** All that is drawn: the blocks, with links that bend or lie loose around them. */
export function extent(board: Drawable, map: RectMap, root: string | null = null): Box | null {
  const all = [bounds(map)].filter((b) => b !== null);
  if (board.links.some((l) => l.via || isLoose(l)))
    for (const { link, dots } of edges(board, map, root)) {
      const { x, y, w, h } = around(outline(dots, false)),
        g = (link.width ?? 3) * 1.5 + 6;
      all.push({ x: x - g, y: y - g, w: w + 2 * g, h: h + 2 * g });
    }
  return all.length ? union(all) : null;
}
