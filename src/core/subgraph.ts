// Blocks with a map of their own: making one, undoing it, and copying a whole board in as one.
import { bringPatterns } from './kinds';
import { layout } from './layout';
import { canvasOf, copied, isLoose, nextLinkId, shift } from './links';
import { patterns } from './projects';
import { repoint } from './refs';
import { reflow, seat } from './spacing';
import { newId } from './store';
import { kidsOf, must, rootOf, within } from './tree';
import type { Board, Link } from './types';

/** Moves the loose ends on a canvas along when the blocks on it move. Fully loose arrows can change canvas with it. */
function carryLoose(links: Link[], dx: number, dy: number, on?: string | null) {
  shift(links, dx, dy);
  for (const l of links)
    if (on !== undefined && !l.from && !l.to) {
      if (on) l.on = on;
      else delete l.on;
    }
}
export function toSubgraph(b: Board, id: string) {
  const it = must(b, id),
    r = layout(b).get(id)!;
  if (it.shape && kidsOf(b, id).length) it.area = { x: r.sx, y: r.sy, w: r.w }; // it lies around them as it did
  const inner = b.links.filter(
    (l) => isLoose(l) && (l.from || l.to) && (l.from || l.to) !== id && within(b, l.from || l.to, id),
  );
  if (!it.graph) carryLoose(inner, -r.x - r.ox, -r.y - r.oy);
  it.graph = true;
  reflow(b, id);
}
export function fromSubgraph(b: Board, id: string) {
  const it = must(b, id),
    ks = kidsOf(b, id),
    arrows = b.links.filter((l) => isLoose(l) && canvasOf(b, l) === id),
    was = ks[0] && { x: ks[0].x, y: ks[0].y };
  it.graph = false;
  it.open = true;
  if (it.shape) {
    delete it.area;
    seat(b, id);
  } else if (ks.length) {
    const x = Math.min(...ks.map((k) => k.x)),
      y = Math.min(...ks.map((k) => k.y));
    for (const k of ks) {
      k.x -= x;
      k.y -= y;
    }
  }
  reflow(b, id);
  const m = layout(b),
    to = ks[0] ? m.get(ks[0].id)! : m.get(id)!;
  carryLoose(arrows, to.x - to.sx - (was?.x ?? 0), to.y - to.sy - (was?.y ?? 0), rootOf(b, id));
}
/** Copies all of `src` into the block `id`, below what is there. */
export function insert(b: Board, src: Board, id: string) {
  const it = must(b, id),
    old = kidsOf(b, id),
    m = layout(b),
    ids = new Map<string, string>();
  it.graph = true;
  it.title ||= src.name;
  const below = Math.max(...old.map((k) => k.y + m.get(k.id)!.h)) + 40,
    dy = old.length ? below - Math.min(...kidsOf(src, null).map((k) => k.y)) : 0;
  for (const s of src.blocks) {
    const n = newId(b);
    ids.set(s.id, n);
    b.blocks.push({ ...structuredClone(s), id: n, y: s.y + (s.parent ? 0 : dy) });
  }
  bringPatterns(b, patterns(src));
  const copies = src.blocks.map((s) => must(b, ids.get(s.id)!));
  for (const c of copies) c.parent = (c.parent && ids.get(c.parent)) || id;
  for (const l of src.links) {
    const c = copied(l, ids, id)!;
    if (canvasOf(src, l) === null) shift([c], 0, dy);
    b.links.push({ id: nextLinkId(b.links), ...c });
  }
  // what the board says about itself is now about its copy, down to the board as a whole
  repoint(b, copies, (r) => (r.board === src.id ? { board: b.id, block: r.block ? ids.get(r.block)! : id } : null));
  reflow(b, id);
}
