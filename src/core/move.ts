// Moving a block, with all it holds, to another board. What pointed to it anywhere follows it there.
import { bringPatterns, patternOf, styleOf } from './kinds';
import { bounds, freeSpot, kidsOf, layout, must, reflow, rootOf, settle, within } from './layout';
import { canvasOf, copied, isLoose, shift } from './links';
import { patterns } from './projects';
import { keyOf, repoint, setRefs, titleOf } from './refs';
import { BOARD, change, list, newId, S, writeAll } from './store';
import type { Block, Board, Link } from './types';

export interface How {
  /** The block stays as a pointer to where it went. Otherwise it leaves altogether. */
  stay: boolean;
  /** Only what is inside moves, and the block points to the board as a whole. */
  contents: boolean;
}
/** A board made for a block takes its contents, if the block stays behind to say what they are. */
export const howFor = (from: Board, id: string, fresh: boolean, stay: boolean): How => ({
  stay,
  contents: fresh && stay && kidsOf(from, id).length > 0,
});

/** Works out both boards after the move, changing neither. `ids`: the new id of every block that moved. */
export function carry(from: Board, id: string, target: Board, { stay, contents }: How) {
  const here = structuredClone(from),
    to = structuredClone(target),
    root = must(here, id),
    moving = here.blocks.filter((b) => within(here, b.id, id) && !(contents && b === root)),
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
  if (!contents) {
    const it = must(to, ids.get(id)!),
      size = layout(to).get(it.id)!,
      rest = { ...to, blocks: to.blocks.filter((b) => b !== it) };
    Object.assign(it, below ? freeSpot(rest, null, size.w, size.h, first, below.y + below.h + 28) : { x: 0, y: 0 });
  }

  // Links: those between moving blocks go along. One to a block left behind is taken over by the pointer.
  let lost = 0,
    n = 0;
  const was = layout(from, rootOf(from, id)).get(id)!,
    is = contents ? was : layout(to).get(ids.get(id)!)!;
  // One tied to nothing at an end goes where its other end goes, or with the subgraph it lies in.
  const carryArrow = (l: Link): Link | null => {
    const lies = !l.from && !l.to;
    if (contents && lies && l.on === id) {
      const { on: _, ...rest } = l;
      return rest;
    }
    const c = copied(l, ids);
    if (c && !contents && canvasOf(from, l) === rootOf(from, id)) shift([c], is.x - was.x, is.y - was.y);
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
      const it = { ...l, from: a ? id : l.from, to: b ? id : l.to },
        twice = (x: typeof l) => x.from === it.from && x.to === it.to && x.dir === it.dir && x.label === it.label;
      if (!stay || it.from === it.to) lost++;
      else if (![...kept, ...untouched].some(twice)) kept.push(it);
    }
  }
  here.links = kept;
  here.blocks = here.blocks.filter((b) => !moving.includes(b) || (stay && b === root));

  for (const b of [here, to]) lead(b, from.id, to, ids);
  if (stay) {
    const at = { board: to.id, ...(contents ? {} : { block: ids.get(id)! }) },
      ref = { ...at, title: titleOf(to, contents ? undefined : ids.get(id))! };
    if (contents) {
      delete root.graph;
      setRefs(root, [...(root.refs ?? []), ref]);
    } else {
      const { x, y, w, title, kind, color, ownColor, look, border, parent } = root;
      const left: Block = { id, title, kind, note: '', detail: '', fields: [], color, parent, x, y, open: true };
      if (w) left.w = w;
      if (ownColor) left.ownColor = ownColor;
      if (look) left.look = look;
      if (border) left.border = border;
      if (root.shape) Object.assign(left, { shape: root.shape, h: root.h }); // a region stays on its map
      setRefs(left, [ref]);
      here.blocks[here.blocks.indexOf(root)] = left;
    }
    reflow(here, id);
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
/** Points a board's refs to where the moved blocks are now. True when it had any. */
function lead(b: Board, from: string, to: Board, ids: Map<string, string>) {
  const was = JSON.stringify(b.blocks.map((x) => x.refs?.map(keyOf)));
  repoint(b, b.blocks, (r) => {
    const block = r.board === from && r.block ? ids.get(r.block) : undefined;
    return block ? { board: to.id, block, title: titleOf(to, block) } : null;
  });
  return JSON.stringify(b.blocks.map((x) => x.refs?.map(keyOf))) !== was;
}
/** Moves a block of the open board. Null when storage refused, and then nothing has changed. */
export function moveOut(id: string, target: Board, how: How) {
  const from = S.board,
    { here, to, ids } = carry(from, id, target, how),
    updated = Date.now(),
    others = list().filter((b) => b.id !== from.id && b.id !== to.id && lead(b, from.id, to, ids));
  const entries = [to, ...others].map((b) => ({ key: BOARD + b.id, raw: JSON.stringify({ ...b, updated }) })),
    back = writeAll(entries);
  if (!back) return null;
  change((b) => {
    b.blocks = here.blocks;
    b.links = here.links;
  });
  return { back, entries };
}
