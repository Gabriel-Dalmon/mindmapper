// Giving blocks room: moving aside what is covered, finding free places, and arranging.
import {
  type Block,
  type Board,
  type Box,
  type Drawable,
  type Point,
  type Size,
  type Spot,
  fitShape,
  fitsAsIs,
  outline,
  room,
  stretch,
  UNIT,
  find,
  kidsOf,
  byParent,
  must,
} from '@mindmapper/format';
import type { RectMap } from './types.ts';
import { place } from './arrange.ts';
import { GAP, layout, isRegion, ownSize, bounds, wordsOf } from './layout.ts';
import { FONT, widthOf } from './text.ts';

const hits = (a: Box, b: Box, g = GAP) =>
  a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;

// Slide away whatever these cover among their siblings, and whatever those cover in turn. They stay put themselves.
// Shapes stay where they were drawn: regions of a map may touch, overlap and have cards on them.
function clear(bs: Block[], sibs: Block[], map: RectMap) {
  const still = bs.filter((b) => !b.shape);
  if (!still.length) return;
  const rect = (s: Block) => {
    const r = map.get(s.id)!;
    return { s, x: s.x, y: s.y, w: r.w, h: r.h };
  };
  const done = still.map(rect),
    todo = sibs.filter((s) => !still.includes(s) && !s.shape).map(rect);
  for (let i = 0; i < done.length; i++)
    for (let j = 0; j < todo.length; j++) {
      const a = done[i],
        c = todo[j];
      if (!hits(a, c, GAP - 1)) continue;
      const moves = [
        [a.x + a.w + GAP - c.x, 0],
        [a.x - GAP - c.w - c.x, 0],
        [0, a.y + a.h + GAP - c.y],
        [0, a.y - GAP - c.h - c.y],
      ];
      const [mx, my] = moves.sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]))[0];
      c.x += mx;
      c.y += my;
      for (let hit, n = 0; n < 500 && (hit = done.find((o) => hits(o, c, GAP - 1))); n++) {
        if (mx) c.x = mx > 0 ? hit.x + hit.w + GAP : hit.x - GAP - c.w;
        else c.y = my > 0 ? hit.y + hit.h + GAP : hit.y - GAP - c.h;
      }
      todo.splice(j--, 1);
      done.push(c);
    }
  for (const r of done) {
    r.s.x = Math.round(r.x);
    r.s.y = Math.round(r.y);
  }
}
function pullIn(p: Block | undefined, sibs: Block[]) {
  // children never sit left of or above their box; grow the box that way instead
  if (!p || p.graph || p.shape) return;
  const dx = Math.min(0, ...sibs.map((s) => s.x)),
    dy = Math.min(0, ...sibs.map((s) => s.y));
  if (dx || dy) {
    for (const s of sibs) {
      s.x -= dx;
      s.y -= dy;
    }
    p.x += dx;
    p.y += dy;
  }
}
// Keep siblings from overlapping: `id` stays put and the ones it covers slide away. Repeats up the tree.
export function reflow(board: Drawable, id: string) {
  for (let b = find(board, id); b; b = find(board, b.parent)) {
    const sibs = kidsOf(board, b.parent);
    clear([b], sibs, layout(board));
    pullIn(find(board, b.parent), sibs);
  }
}
/** The same for several that were moved together: none of them pushes another. */
export function reflowAll(board: Drawable, ids: string[]) {
  for (const [p, bs] of byParent(ids.map((id) => must(board, id)))) {
    const sibs = kidsOf(board, p),
      map = layout(board);
    if (!keepIn(find(board, p), bs, sibs, map)) clear(bs, sibs, map);
    pullIn(find(board, p), sibs);
    if (p) reflow(board, p);
  }
}
/**
 * Finds room for `bs` inside the shape `p` as it is, so that it neither grows nor moves for them: where they are, if what
 * they cover can slide away inside it, or else at the nearest free place. False when there is none.
 */
function keepIn(p: Block | undefined, bs: Block[], sibs: Block[], map: RectMap) {
  const r = p && map.get(p.id);
  if (!isRegion(p) || !r?.open) return false;
  const { w, h } = ownSize(p),
    poly = outline(stretch(p.shape, w / UNIT, h / UNIT)),
    text = wordsOf(r.face!),
    box = (b: Block): Box => {
      const { sx, sy, w, h } = map.get(b.id)!;
      return { x: b.x + sx, y: b.y + sy, w, h };
    },
    rest = sibs.filter((b) => !bs.includes(b)),
    others = rest.map(box);
  if (!fitsAsIs(poly, text, others)) return false; // it is drawn larger for them already
  const was = rest.map(({ x, y }) => ({ x, y }));
  clear(bs, sibs, map);
  if (fitsAsIs(poly, text, sibs.map(box))) return true;
  rest.forEach((b, i) => Object.assign(b, was[i]));
  const solid = rest.filter((b) => !b.shape).map(box),
    by = nearest(
      6,
      (x, y) => {
        const mine = bs.map((b) => ({ b, at: { ...box(b), x: box(b).x + x, y: box(b).y + y } }));
        return (
          !mine.some(({ b, at }) => !b.shape && solid.some((o) => hits(o, at, GAP - 1))) &&
          fitsAsIs(poly, text, [...others, ...mine.map((m) => m.at)])
        );
      },
      Math.hypot(w, h),
    );
  if (!by) return false;
  for (const b of bs) {
    b.x += by.x;
    b.y += by.y;
  }
  return true;
}
/**
 * Gives a shape that is drawn larger for its contents that size as its own. From then on they can be moved about in it
 * without it following them. Nothing moves on the map. Returns the layout, a new one if anything was changed.
 */
export function keepSize(board: Drawable, map: RectMap, root: string | null, id: string | null): RectMap {
  const b = find(board, id);
  for (let i = 0; i < 5 && isRegion(b) && b.open; i++) {
    const r = map.get(b.id),
      own = ownSize(b);
    if (!r || (r.w === own.w && r.h === own.h && !r.sx && !r.sy)) break;
    // a pixel more on every side, for what was rounded
    const dx = r.sx - 1,
      dy = r.sy - 1;
    Object.assign(b, { x: b.x + dx, y: b.y + dy, w: r.w + 2, h: r.h + 2 });
    for (const k of kidsOf(board, b.id)) {
      k.x -= dx;
      k.y -= dy;
    }
    map = layout(board, root);
  }
  return map;
}
/** For several that were lined up: whatever else is there stays put, and they go together to the nearest place with room. */
export function fitIn(board: Drawable, ids: string[]) {
  for (const [p, bs] of byParent(ids.map((id) => must(board, id)))) {
    const sibs = kidsOf(board, p),
      map = layout(board),
      box = (b: Block): Box => ({ x: b.x, y: b.y, w: map.get(b.id)!.w, h: map.get(b.id)!.h }),
      mine = bs.filter((b) => !b.shape).map(box),
      others = sibs.filter((b) => !b.shape && !bs.includes(b)).map(box),
      by = nearest(GAP, (x, y) =>
        mine.every((m) => !others.some((o) => hits(o, { ...m, x: m.x + x, y: m.y + y }, GAP - 1))),
      );
    if (by)
      for (const b of bs) {
        b.x += by.x;
        b.y += by.y;
      }
    pullIn(find(board, p), sibs);
    if (p) reflow(board, p);
  }
}
/** The closest spot to 0,0 that is `ok`, looking around it in rings `step` apart and downwards first. */
function nearest(step: number, ok: (x: number, y: number) => boolean, far = 4000): Spot | null {
  for (let d = 0; d < far; d += step)
    for (let i = 0; i < (d ? 16 : 1); i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 8,
        x = Math.round(d * Math.cos(a)),
        y = Math.round(d * Math.sin(a));
      if (ok(x, y)) return { x, y };
    }
  return null;
}
// The same for a whole board whose cards changed size, innermost groups first.
export function settle(board: Drawable) {
  const by = new Map(board.blocks.map((b) => [b.id, b])),
    groups = byParent(board.blocks),
    depth = (p: string | null) => {
      let d = 0;
      for (let b = by.get(p ?? ''); b; b = by.get(b.parent ?? '')) d++;
      return d;
    };
  const levels: [string | null, Block[]][][] = [];
  for (const [p, sibs] of groups) (levels[depth(p)] ||= []).push([p, sibs]);
  for (const level of levels.reverse()) {
    const map = layout(board);
    for (const [p, sibs] of level || []) {
      for (const b of [...sibs].sort((a, c) => a.y - c.y || a.x - c.x)) clear([b], sibs, map);
      pullIn(by.get(p ?? ''), sibs);
    }
  }
}

export function freeSpot(board: Drawable, parent: string | null, w: number, h: number, x: number, y: number): Spot {
  const map = layout(board),
    rs = kidsOf(board, parent).map((b): Box => {
      const r = map.get(b.id)!;
      return { x: b.x + r.sx, y: b.y + r.sy, w: r.w, h: r.h };
    });
  const up = find(board, parent),
    boxed = up && !up.graph && !up.shape,
    ok = (px: number, py: number) => !(boxed && (px < 0 || py < 0)) && !rs.some((r) => hits(r, { x: px, y: py, w, h }));
  if (isRegion(up)) {
    // in a shape: where it has most room, whatever was asked for
    const r = map.get(up.id)!,
      words = { ...r.face!, x: r.face!.x + r.sx, y: r.face!.y + r.sy },
      own = r.poly!.map(([px, py]): Point => [px + r.sx, py + r.sy]),
      at = room(own, w + GAP, h + GAP, [...rs, words]);
    rs.push(words);
    x = Math.round(at.x - w / 2);
    y = Math.round(at.y - h / 2);
  }
  const by = nearest(28, (dx, dy) => ok(x + dx, y + dy));
  return { x: x + (by?.x ?? 0), y: y + (by?.y ?? 0) };
}

// Automatic arrangement, following board.structure (see arrange.js). A free board: linked siblings form rows that follow the arrows; unlinked ones form a grid.
export function arrange(board: Drawable, parent: string | null = null, only: Set<string> | null = null) {
  order(board, parent, only);
  const map = layout(board),
    ks = kidsOf(board, parent).filter((k) => !only || only.has(k.id));
  for (const k of ks) {
    // it was placed as drawn
    k.x -= map.get(k.id)!.sx;
    k.y -= map.get(k.id)!.sy;
  }
  if (isRegion(find(board, parent))) seat(board, parent!, ks);
}
/** Moves blocks, as they stand to each other, to the roomiest place of the shape they are in. */
export function seat(board: Drawable, id: string, ks = kidsOf(board, id)) {
  if (!ks.length) return;
  const b = must(board, id),
    map = layout(board),
    { w, h } = ownSize(b),
    x = Math.min(...ks.map((k) => k.x + map.get(k.id)!.sx)),
    y = Math.min(...ks.map((k) => k.y + map.get(k.id)!.sy)),
    bw = Math.max(...ks.map((k) => k.x + map.get(k.id)!.sx + map.get(k.id)!.w)) - x,
    bh = Math.max(...ks.map((k) => k.y + map.get(k.id)!.sy + map.get(k.id)!.h)) - y,
    at = room(outline(stretch(b.shape!, w / UNIT, h / UNIT)), bw, bh);
  for (const k of ks) {
    k.x += Math.round(at.x - bw / 2 - x);
    k.y += Math.round(at.y - bh / 2 - y);
  }
}
/** Where the shape of a subgraph lies around its contents: where someone put it, or close around them. */
export function areaOf(board: Pick<Board, 'blocks' | 'links' | 'detail'>, id: string | null, map = layout(board, id)) {
  const b = find(board, id);
  if (!b?.shape) return null;
  const own = ownSize(b),
    ratio = own.h / own.w;
  if (b.area) return { ...b.area, h: b.area.w * ratio };
  const w = 480 / Math.max(1, ratio),
    h = w * ratio,
    all = bounds(map) ?? { x: 0, y: 0, w: 0, h: 0 },
    x = Math.round(all.x + (all.w - w) / 2),
    y = Math.round(all.y + (all.h - h) / 2);
  const kids = [...map.values()].filter((r) => r.visible).map((r) => ({ x: r.x - x, y: r.y - y, w: r.w, h: r.h })),
    { k, dx, dy } = fitShape(b.shape, w, h, { w: 0, h: 0 }, kids);
  return { x: x + dx, y: y + dy, w: w * k, h: h * k };
}
function order(board: Drawable, parent: string | null, only: Set<string> | null) {
  const all = kidsOf(board, parent),
    ks = only ? all.filter((b) => only.has(b.id)) : all;
  for (const k of ks) if (kidsOf(board, k.id).length) arrange(board, k.id);
  if (!ks.length) return;
  const map = layout(board),
    at = new Map(ks.map((k, i) => [k.id, i])),
    n = ks.length,
    dim = (i: number): Size => map.get(ks[i].id)!;
  const lift = (id: string) => {
    for (let b = find(board, id); b; b = find(board, b.parent)) if (at.has(b.id)) return at.get(b.id)!;
    return -1;
  };
  if (board.structure && board.structure !== 'free') {
    const links = board.links
      .map((l) => ({
        a: lift(l.from),
        b: lift(l.to),
        dir: l.dir,
        lw: l.label ? widthOf(l.label, FONT.k) + 22 : 0,
      }))
      .filter((l) => l.a >= 0 && l.b >= 0 && l.a !== l.b);
    place(board.structure, n, links, dim, (i) => (ks[i].kind || '').toLowerCase()).forEach((p, i) => {
      ks[i].x = Math.round(p.x);
      ks[i].y = Math.round(p.y);
    });
    return;
  }
  const es = board.links
    .map((l): [number, number, boolean] => [lift(l.from), lift(l.to), l.dir === '->'])
    .filter(([a, b]) => a >= 0 && b >= 0 && a !== b);
  const rows: number[][] = [];
  if (es.length) {
    const next: number[][] = ks.map(() => []),
      near: number[][] = ks.map(() => []),
      state: number[] = [],
      good: Point[] = [],
      rank: number[] = Array(n).fill(0);
    for (const [a, b, d] of es) {
      near[a].push(b);
      near[b].push(a);
      if (d) next[a].push(b);
    }
    const walk = (a: number) => {
      state[a] = 1;
      for (const b of next[a]) {
        if (state[b] === 1) continue;
        good.push([a, b]);
        if (!state[b]) walk(b);
      }
      state[a] = 2;
    };
    ks.forEach((_, i) => {
      if (!state[i]) walk(i);
    });
    if (good.length) {
      for (let i = 0, moved = true; i < n && moved; i++) {
        moved = false;
        for (const [a, b] of good)
          if (rank[b] <= rank[a] && rank[a] < n) {
            rank[b] = rank[a] + 1;
            moved = true;
          }
        for (const [a, b, d] of es)
          if (!d && rank[a] !== rank[b]) {
            rank[a] = rank[b] = Math.max(rank[a], rank[b]);
            moved = true;
          }
      }
    } else {
      const seen = new Set();
      ks.forEach((_, s) => {
        if (seen.has(s) || !near[s].length) return;
        seen.add(s);
        const q = [s];
        for (const a of q)
          for (const b of near[a])
            if (!seen.has(b)) {
              seen.add(b);
              rank[b] = rank[a] + 1;
              q.push(b);
            }
      });
    }
    const loose = ks.map((_, i) => i).filter((i) => !near[i].length),
      top = Math.max(...rank) + 1;
    loose.forEach((i) => (rank[i] = top));
    const pos: number[] = [];
    for (const r of [...new Set(rank)].sort((a, b) => a - b)) {
      const row = rank.map((v, i) => (v === r ? i : -1)).filter((i) => i >= 0);
      const key = (i: number) => {
        const p = near[i].filter((j) => pos[j] != null);
        return p.length ? p.reduce((s, j) => s + pos[j], 0) / p.length : i / n;
      };
      const keys = new Map(row.map((i) => [i, key(i)]));
      row.sort((a, b) => keys.get(a)! - keys.get(b)!);
      for (const i of [...row])
        for (const [a, b, d] of es) {
          // keep plain-linked pairs side by side
          const j = a === i ? b : b === i ? a : -1;
          if (d || j < 0 || row.indexOf(j) <= row.indexOf(i) + 1) continue;
          row.splice(row.indexOf(j), 1);
          row.splice(row.indexOf(i) + 1, 0, j);
        }
      row.forEach((i, c) => (pos[i] = (c + 0.5) / row.length));
      for (let c = 0; c < row.length; c += 6) rows.push(row.slice(c, c + 6));
    }
  } else {
    const c = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i += c) rows.push(ks.map((_, j) => j).slice(i, i + c));
  }
  const g = es.length ? 64 : GAP,
    widths = rows.map((r) => r.reduce((s, i) => s + dim(i).w + g, -g)),
    W = Math.max(...widths);
  let y = 0;
  rows.forEach((row, ri) => {
    let x = es.length ? (W - widths[ri]) / 2 : 0;
    for (const i of row) {
      ks[i].x = Math.round(x);
      ks[i].y = Math.round(y);
      x += dim(i).w + g;
    }
    y += Math.max(...row.map((i) => dim(i).h)) + g;
  });
}
