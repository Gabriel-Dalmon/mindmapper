// Moving blocks, with all they hold, to another board. What pointed to it anywhere follows it there.
import { BOARD, writeAll } from './storage';
import { bringPatterns, patternOf, styleOf } from './kinds';
import { bounds, layout } from './layout';
import { freeSpot, reflowAll, settle } from './spacing';
import { kidsOf, must, rootOf, within } from './tree';
import { canvasOf, copied, isLoose, shift } from './links';
import { arrowsWith, boxOf } from './several';
import { patterns } from './projects';
import { keyOf, repoint, setRefs, titleOf } from './refs';
import { change, list, newId, S } from './store';
import type { Block, Board, Link } from './types';

export interface How {
  /** The block stays as a pointer to where it went. Otherwise it leaves altogether. */
  stay: boolean;
  /** Only what is inside moves, and the block points to the board as a whole. */
  contents: boolean;
}
/** A board made for a block takes its contents, if the block stays behind to say what they are. */
export const howFor = (from: Board, ids: string[], fresh: boolean, stay: boolean): How => ({
  stay,
  contents: fresh && stay && ids.length === 1 && kidsOf(from, ids[0]).length > 0,
});

/** Works out both boards after the move, changing neither. `ids`: the new id of every block that moved. */
export function carry(from: Board, tops: string[], target: Board, { stay, contents }: How) {
  const here = structuredClone(from),
    to = structuredClone(target),
    canvas = rootOf(from, tops[0]),
    topOf = new Map(here.blocks.flatMap((b) => tops.filter((t) => within(here, b.id, t)).map((t) => [b.id, t]))),
    moving = here.blocks.filter((b) => topOf.has(b.id) && !(contents && tops.includes(b.id))),
    fresh: Block[] = [],
    ids = new Map<string, string>();
  const below = bounds(layout(to)),
    first = Math.min(...kidsOf(to, null).map((b) => b.x));
  for (const b of moving) {
    const n = newId(to);
    ids.set(b.id, n);
    fresh.push({ ...b, id: n, parent: null });
    to.blocks.push(fresh.at(-1)!);
  }
  moving.forEach((b, i) => (fresh[i].parent = (b.parent && ids.get(b.parent)) || null));
  if (from.detail !== to.detail) settle(to); // cards show more or less there
  // how far the canvas they were on is from the one they are on now
  let by = { x: 0, y: 0 };
  if (!contents) {
    const was = layout(from, canvas),
      at = boxOf(was, tops)!,
      news = tops.map((t) => ids.get(t)!),
      rest = { ...to, blocks: to.blocks.filter((b) => !news.includes(b.id)) },
      spot = below ? freeSpot(rest, null, at.w, at.h, first, below.y + below.h + 28) : { x: 0, y: 0 };
    by = { x: spot.x - at.x, y: spot.y - at.y };
    tops.forEach((t, i) => {
      const r = was.get(t)!;
      // where it was drawn, seen from the others
      Object.assign(must(to, news[i]), { x: Math.round(r.x - r.sx + by.x), y: Math.round(r.y - r.sy + by.y) });
    });
  }

  // Links: those between moving blocks go along. One to a block left behind is taken over by the pointer.
  let lost = 0,
    n = 0;
  const arrows = contents ? new Set<string>() : arrowsWith(from, layout(from, canvas), canvas, tops);
  // One tied to nothing at an end goes where its other end goes, or with the blocks it lies among.
  const carryArrow = (l: Link): Link | null => {
    const lies = !l.from && !l.to,
      { on: _, ...rest } = l;
    if (contents && lies && l.on === tops[0]) return rest;
    const c = lies && arrows.has(l.id) ? structuredClone(rest) : copied(l, ids);
    if (c && !contents && canvasOf(from, l) === canvas) shift([c], by.x, by.y);
    return c && { ...c, id: l.id };
  };
  const kept: Board['links'] = [],
    untouched = here.links.filter((l) => !ids.has(l.from) && !ids.has(l.to));
  for (const l of here.links) {
    const a = ids.get(l.from),
      b = ids.get(l.to);
    const along = isLoose(l) && carryArrow(l);
    if (along || (a && b)) {
      do n++;
      while (to.links.some((x) => x.id === 'l' + n));
      to.links.push({ ...(along || { ...l, from: a!, to: b! }), id: 'l' + n });
    } else if (!a && !b) kept.push(l);
    else {
      const it = { ...l, from: topOf.get(l.from) ?? l.from, to: topOf.get(l.to) ?? l.to },
        twice = (x: typeof l) => x.from === it.from && x.to === it.to && x.dir === it.dir && x.label === it.label;
      if (!stay || it.from === it.to) lost++;
      else if (![...kept, ...untouched].some(twice)) kept.push(it);
    }
  }
  here.links = kept;
  here.blocks = here.blocks.filter((b) => !moving.includes(b) || (stay && tops.includes(b.id)));

  for (const b of [here, to]) lead(b, from.id, to, ids);
  if (stay) {
    here.blocks = here.blocks.map((b) =>
      tops.includes(b.id) ? pointer(b, to, contents ? undefined : ids.get(b.id)) : b,
    );
    reflowAll(here, tops);
  }
  const known = patterns(to),
    { kinds, linkStyles } = patterns(from);
  bringPatterns(to, {
    kinds: kinds?.filter((p) => !patternOf(known, p.name) && fresh.some((b) => patternOf({ kinds: [p] }, b.kind))),
    linkStyles: linkStyles?.filter(
      (s) => !styleOf(known, s.name) && to.links.some((l) => styleOf({ linkStyles: [s] }, l.label)),
    ),
  });
  return { here, to, ids, lost };
}
/** What stays of a block: where it went, to `block` or to the board as a whole. */
function pointer(b: Block, to: Board, block?: string): Block {
  const ref = { board: to.id, ...(block ? { block } : {}), title: titleOf(to, block)! };
  if (!block) {
    delete b.graph;
    setRefs(b, [...(b.refs ?? []), ref]);
    return b;
  }
  const { id, x, y, w, h, title, kind, color, ownColor, look, border, parent, shape } = b,
    left: Block = {
      ...{ id, title, kind, note: '', detail: '', fields: [], color, parent, x, y, open: true },
      ...(w && { w }),
      ...(ownColor && { ownColor }),
      ...(look && { look }),
      ...(border && { border }),
      ...(shape && { shape, h }), // a region stays on its map
    };
  setRefs(left, [ref]);
  return left;
}
/** Points a board's refs to where the moved blocks are now. True when it had any. */
function lead(b: Board, from: string, to: Board, ids: Map<string, string>) {
  const was = JSON.stringify(b.blocks.map((x) => x.refs?.map(keyOf)));
  repoint(b, b.blocks, (r) => {
    const block = r.board === from && r.block ? ids.get(r.block) : undefined;
    return block ? { board: to.id, block, title: titleOf(to, block) } : null;
  });
  return JSON.stringify(b.blocks.map((x) => x.refs?.map(keyOf))) !== was;
}
/** Moves blocks of the open board. Null when storage refused, and then nothing has changed. */
export function moveOut(tops: string[], target: Board, how: How) {
  const from = S.board,
    { here, to, ids } = carry(from, tops, target, how),
    updated = Date.now(),
    others = structuredClone(list()).filter((b) => b.id !== from.id && b.id !== to.id && lead(b, from.id, to, ids));
  const entries = [to, ...others].map((b) => ({ key: BOARD + b.id, raw: JSON.stringify({ ...b, updated }) })),
    back = writeAll(entries);
  if (!back) return null;
  change((b) => {
    b.blocks = here.blocks;
    b.links = here.links;
  });
  return { back, entries };
}
