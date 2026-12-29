// Typing a chain: a new block related to the last one, in a clear place next to it.
import { change, newId, S } from './store';
import { giveKind } from './projects';
import { find, kidsOf, must } from './tree';
import { freeSpot, reflow } from './spacing';
import { GAP, isRegion, layout, WIDTH } from './layout';
import { randomColor } from './palette';
import type { Block, Content, Link } from './types';

/** Link names on this board, most used first. */
export function linkNames(board: Content) {
  const n = new Map<string, number>();
  for (const l of board.links) if (l.label) n.set(l.label, (n.get(l.label) || 0) + 1);
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 12);
}
// First clear place from (x, y): try to the sides of the flow, nearest first, then one step further along it.
function clearSpot(board: Content, parent: string | null, w: number, h: number, x: number, y: number, right: boolean) {
  // right: search along the row (for Beside) instead of downwards
  const map = layout(board),
    boxed = parent && !must(board, parent).graph;
  const rs = kidsOf(board, parent).map((b) => ({ x: b.x, y: b.y, w: map.get(b.id)!.w, h: map.get(b.id)!.h }));
  const ok = (px: number, py: number) =>
    !(boxed && (px < 0 || py < 0)) &&
    !rs.some((r) => px < r.x + r.w + GAP && r.x < px + w + GAP && py < r.y + r.h + GAP && r.y < py + h + GAP);
  for (let along = 0; along < 60; along++)
    for (let i = 0; i < 13; i++) {
      const side = Math.ceil(i / 2) * (i % 2 ? 1 : -1),
        px = right ? x + along * 40 : x + side * (w + 28),
        py = right ? y + side * (h + 28) : y + along * 40;
      if (ok(px, py)) return { x: Math.round(px), y: Math.round(py) };
    }
  return { x: Math.round(x), y: Math.round(y) };
}
export const sourceOf = (board: Content, id: string) => board.links.find((l) => l.to === id);

export type Relation = 'next' | 'beside' | 'inside';
/** Adds a block next to, beside or inside the block `at`, linked as its neighbours are. Returns its id. */
export function addRelated(
  at: string,
  rel: Relation,
  title: string,
  label: string,
  link: (b: Content, from: string, to: string) => Link,
) {
  const id = newId(S.board);
  change((b) => {
    const cur = must(b, at),
      inside = rel === 'inside',
      parent = inside ? at : cur.parent,
      kids = inside ? kidsOf(b, at) : [],
      src = rel === 'beside' ? sourceOf(b, at) : null;
    const nb: Block = {
      id,
      title,
      kind: inside ? kids.at(-1)?.kind || '' : cur.kind,
      note: '',
      detail: '',
      fields: [],
      color: randomColor(b.blocks),
      parent,
      x: 0,
      y: 0,
      open: true,
    };
    giveKind(b, nb); // before it is measured
    const map = layout(b),
      r = map.get(at)!,
      size = layout({ id: b.id, kinds: b.kinds, blocks: [{ ...nb, parent: null }], links: [] }).get(id)!,
      far = 64;
    let { x, y } = cur;
    if (inside) {
      cur.open = true;
      x = kids[0]?.x ?? 0;
      y = kids.length ? Math.max(...kids.map((k) => k.y + map.get(k.id)!.h)) + GAP : 0;
    } else if (rel === 'next') y += r.h + far;
    else x += r.w + 28;
    Object.assign(
      nb,
      isRegion(find(b, parent))
        ? freeSpot(b, parent, size.w, size.h, x, y)
        : clearSpot(b, parent, size.w || WIDTH, size.h, x, y, rel === 'beside'),
    );
    b.blocks.push(nb);
    const from = rel === 'next' ? at : src?.from;
    if (from) {
      const l = link(b, from, id);
      l.label = label.trim();
      if (src) l.dir = src.dir;
    }
    reflow(b, id);
  });
  return id;
}
