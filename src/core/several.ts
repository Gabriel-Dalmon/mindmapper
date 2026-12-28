// Several blocks at once: which ones, what goes along with them, and moving, copying or taking them away together.
import {
  bounds,
  edges,
  find,
  freeSpot,
  isRegion,
  kidsOf,
  layout,
  must,
  PAD,
  reflow,
  reflowAll,
  rootOf,
  within,
} from './layout';
import { canvasOf, copied, goesWith, isLoose, nextLinkId, shift } from './links';
import { patternOf, styleOf } from './kinds';
import { repoint } from './refs';
import { newId } from './store';
import type { Block, Board, Box, Content, Part, RectMap } from './types';

/** Those not already inside another one of them. */
export function topsOf(board: Pick<Content, 'blocks'>, ids: Iterable<string>) {
  const all = new Set(ids);
  return board.blocks
    .filter((b) => all.has(b.id))
    .filter((b) => {
      for (let p = find(board, b.parent); p; p = find(board, p.parent)) if (all.has(p.id)) return false;
      return true;
    })
    .map((b) => b.id);
}
/** With everything inside them. */
export const insideOf = (board: Pick<Content, 'blocks'>, tops: string[]) =>
  new Set(board.blocks.filter((b) => tops.some((t) => within(board, b.id, t))).map((b) => b.id));
/** The blocks a box drawn on the map takes in: cards it touches, but what holds others only when all of it is in the box. */
export function caughtBy(map: RectMap, a: Box) {
  const out: string[] = [];
  for (const [id, r] of map) {
    if (!r.visible) continue;
    const whole = r.box || isRegion(r.b),
      hit = whole
        ? r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h
        : r.x < a.x + a.w && r.y < a.y + a.h && r.x + r.w > a.x && r.y + r.h > a.y;
    if (hit) out.push(id);
  }
  return out;
}
/** Around some of the blocks. */
export const boxOf = (map: RectMap, ids: string[]) =>
  bounds(new Map(ids.flatMap((id) => (map.has(id) ? [[id, map.get(id)!] as const] : []))));
/** Arrows with loose ends that belong to the blocks: tied to one of them, or lying among several. */
export function arrowsWith(board: Board, map: RectMap, root: string | null, tops: string[]): Set<string> {
  const out = new Set<string>();
  if (!tops.length || !board.links.some(isLoose)) return out;
  const all = insideOf(board, tops),
    area = tops.length > 1 ? boxOf(map, tops) : null;
  for (const e of edges(board, map, root)) {
    const l = e.link;
    if (!isLoose(l) || canvasOf(board, l) !== root) continue;
    if (l.from || l.to) {
      if (all.has(l.from || l.to)) out.add(l.id);
    } else if (
      area &&
      e.dots.every((d) => d.x >= area.x && d.x <= area.x + area.w && d.y >= area.y && d.y <= area.y + area.h)
    )
      out.add(l.id);
  }
  return out;
}

/* These edit the board they are given */
/** Puts blocks into another, or on the canvas, standing to each other as they did. `at`: where their corner goes. */
function putInto(b: Board, map: RectMap, tops: string[], parent: string | null, at: { x: number; y: number }) {
  const from = boxOf(map, tops)!;
  for (const id of tops) {
    const it = must(b, id),
      r = map.get(id)!;
    it.parent = parent;
    it.x = Math.round(at.x + r.x - r.sx - from.x);
    it.y = Math.round(at.y + r.y - r.sy - from.y);
  }
}
/** Drops them where they were carried to: `into` as the block that took them in, or `stay` when each stays where it belongs. */
export function dropAll(
  b: Board,
  map: RectMap,
  root: string | null,
  tops: string[],
  { dx, dy, into, stay }: { dx: number; dy: number; into: string | null; stay: boolean },
) {
  const to = into && into !== root ? map.get(into) : undefined;
  if (stay || !to?.b.graph) {
    const along = arrowsWith(b, map, root, tops);
    shift(
      b.links.filter((l) => along.has(l.id)),
      dx,
      dy,
    );
  }
  if (stay)
    for (const id of tops) {
      const it = must(b, id);
      it.x = Math.round(it.x + dx);
      it.y = Math.round(it.y + dy);
    }
  else {
    const from = boxOf(map, tops)!,
      ks = kidsOf(b, into).filter((k) => !tops.includes(k.id)),
      open = !to || to.box || (isRegion(to.b) && to.open);
    putInto(
      b,
      map,
      tops,
      into,
      open
        ? { x: from.x + dx - (to ? to.x + to.ox : 0), y: from.y + dy - (to ? to.y + to.oy : 0) }
        : { x: 0, y: ks.length ? Math.max(...ks.map((k) => k.y + map.get(k.id)!.h)) + PAD : 0 },
    );
  }
  reflowAll(b, tops);
}
/** Copies them to the right of where they are. Returns the new blocks in the same order. */
export function copyAll(b: Board, map: RectMap, root: string | null, tops: string[]): string[] {
  const all = insideOf(b, tops),
    along = arrowsWith(b, map, root, tops),
    src = b.blocks.filter((x) => all.has(x.id)),
    links = [...b.links],
    ids = new Map<string, string>(),
    by = boxOf(map, tops)!.w + PAD;
  for (const s of src) {
    const n = newId(b);
    ids.set(s.id, n);
    b.blocks.push({ ...structuredClone(s), id: n });
  }
  const copies = src.map((s) => must(b, ids.get(s.id)!));
  repoint(b, copies, (r) => (r.board === b.id && ids.has(r.block!) ? { ...r, block: ids.get(r.block!) } : null));
  for (const s of src) if (!tops.includes(s.id)) must(b, ids.get(s.id)!).parent = ids.get(s.parent!)!;
  const canvas = rootOf(b, tops[0]);
  for (const l of links) {
    const { id: _, ...rest } = structuredClone(l),
      c = !l.from && !l.to && along.has(l.id) ? rest : copied(l, ids);
    if (!c) continue;
    if (canvasOf(b, l) === canvas) shift([c], by, 0);
    b.links.push({ id: nextLinkId(b.links), ...c });
  }
  const fresh = tops.map((id) => ids.get(id)!);
  for (const id of fresh) must(b, id).x += by;
  reflowAll(b, fresh);
  return fresh;
}
export function removeAll(b: Board, map: RectMap, root: string | null, tops: string[]) {
  const gone = insideOf(b, tops),
    along = arrowsWith(b, map, root, tops);
  b.blocks = b.blocks.filter((x) => !gone.has(x.id));
  b.links = b.links.filter((l) => !along.has(l.id) && !goesWith(l, gone));
}
/** Into one block, or on the canvas `root`, in a free place. */
export function placeAll(b: Board, map: RectMap, root: string | null, tops: string[], parent: string | null) {
  const box = boxOf(map, tops)!,
    rest = { ...b, blocks: b.blocks.filter((k) => !tops.includes(k.id)) },
    at = parent === root ? box : { x: 0, y: 0 };
  putInto(b, map, tops, parent, freeSpot(rest, parent, box.w, box.h, at.x, at.y));
  reflowAll(b, tops);
}
/** Puts them in `box`, a new block that takes their place. */
export function groupAll(b: Board, map: RectMap, tops: string[], box: Block) {
  const at = boxOf(map, tops)!,
    parents = new Set(tops.map((id) => must(b, id).parent)),
    parent = parents.size === 1 ? [...parents][0] : box.parent,
    home = parent === box.parent ? undefined : map.get(parent ?? '');
  b.blocks.push(box);
  box.parent = parent;
  putInto(b, map, tops, box.id, { x: 0, y: 0 });
  // so that they stay where they are, and the box closes around them
  const r = layout(b).get(box.id)!;
  box.x = Math.round(at.x - r.ox - (home ? home.x + home.ox : 0));
  box.y = Math.round(at.y - r.oy - (home ? home.y + home.oy : 0));
  reflow(b, box.id);
}
/** Only these blocks, with what is inside them and the links between them, as a board to export. */
export function partOf(board: Board, map: RectMap, root: string | null, tops: string[]): Part & { id: string } {
  const all = insideOf(board, tops),
    along = arrowsWith(board, map, root, tops),
    among = (l: Board['links'][number]) => all.has(l.from) && all.has(l.to);
  const links = board.links
      .filter((l) => along.has(l.id) || among(l) || (l.on != null && all.has(l.on)))
      .map((l) => {
        if (l.on !== root || root === null) return l;
        const { on: _, ...rest } = l; // its canvas is not part of this
        return rest;
      }),
    blocks = board.blocks
      .filter((b) => all.has(b.id))
      .map((b) => {
        const r = map.get(b.id);
        return tops.includes(b.id) && r
          ? { ...b, parent: null, x: Math.round(r.x - r.sx), y: Math.round(r.y - r.sy) }
          : b;
      });
  return {
    ...board,
    partOf: board.name,
    inbox: [],
    blocks,
    links,
    outside: board.links
      .filter((l) => !isLoose(l) && all.has(l.from) !== all.has(l.to))
      .map((l) => {
        const o = must(board, all.has(l.from) ? l.to : l.from);
        return { ...l, other: o.id, title: o.title || 'Untitled' };
      }),
    kinds: board.kinds?.filter((p) => blocks.some((b) => patternOf({ kinds: [p] }, b.kind))),
    linkStyles: board.linkStyles?.filter((s) => links.some((l) => styleOf({ linkStyles: [s] }, l.label))),
  };
}
