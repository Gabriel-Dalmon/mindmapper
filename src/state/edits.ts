// Changing the board, whichever button, key or gesture it came from.
import { get } from '../core/storage';
import { change, S } from '../core/store';
import {
  newId,
  must,
  kidsOf,
  nameOf,
  rootOf,
  randomColor,
  nextLinkId,
  type Board,
  type Content,
  type Detail,
  type Direction,
  type Link,
  type Spot,
  type Structure,
  blank,
} from '@mindmapper/format';
import {
  arrange,
  freeSpot,
  reflow,
  reflowAll,
  settle,
  layout,
  WIDTH,
  copyAll,
  dropAll,
  placeAll,
  removeAll,
} from '@mindmapper/layout';
import { STRUCTURE_HINTS } from '../core/structures';
import { centre, fit, middle, reveal } from '../map/camera';
import { scene } from '../map/scene';
import { fromSubgraph, insert, toSubgraph } from '../core/subgraph';
import { ui } from './ui';
import { select, editBlock, jump, go, tapLink, enter } from './moving';
import { undoToast, closePanel, plural, toast } from './messages';

const set = ui.setState,
  now = ui.getState;

export const linkOf = (b: Content, id: string) => b.links.find((l) => l.id === id)!;
export const ARROWS: [Direction, string][] = [
  ['->', '→ One-way'],
  ['--', '— Plain'],
  ['<->', '↔ Two-way'],
];
/** The kind of arrow used last. */
export const lastDirection = () => ARROWS.find(([d]) => d === get('blockplan.dir'))?.[0] ?? '->';
export function addLink(b: Content, from: string, to: string): Link {
  b.links.push({ id: nextLinkId(b.links), from, to, dir: lastDirection(), label: '' });
  return b.links.at(-1)!;
}
/** A new block, linked from others if it was tapped for them. */
export function createAt(p: Spot, from: string[] = []) {
  const id = newId(S.board);
  change((b) => {
    const at = { x: Math.round(p.x - WIDTH / 2), y: Math.round(p.y - 24) };
    b.blocks.push(blank(id, { color: randomColor(b.blocks), parent: now().root, ...at }));
    for (const f of from) addLink(b, f, id);
    reflow(b, id);
  });
  select(id);
  editBlock(id, true);
}
/** A new live list in a free place, near `p` or inside another block. */
export function addList(p: Spot, parent: string | null) {
  const id = newId(S.board);
  change((b) => {
    const it = blank(id, { color: randomColor(b.blocks), parent: parent ?? now().root, list: {} });
    b.blocks.push(it);
    const { w, h } = layout(b, rootOf(b, id)).get(id)!,
      rest = { ...b, blocks: b.blocks.filter((k) => k !== it) },
      at = parent ? { x: 0, y: 0 } : { x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2) };
    Object.assign(it, freeSpot(rest, it.parent, w, h, at.x, at.y));
    reflow(b, id);
  });
  go(id);
  editBlock(id, true);
}

/** Marks blocks as the ways into the subgraph they are in, or takes that back. */
export const setEntrance = (ids: string[], on: boolean) =>
  change((b) => {
    for (const id of ids) {
      const it = must(b, id);
      if (on) it.entrance = true;
      else delete it.entrance;
    }
    reflowAll(b, ids);
  });

/* One block or more. `ids` holds none that is inside another of them. */
export function removeBlocks(ids: string[]) {
  let n = 0;
  change((b) => (n = removeAll(b, scene(), now().root, ids)));
  set({ sel: null, task: null, panel: null });
  undoToast(n > 1 ? `${n} blocks deleted` : 'Block deleted');
}
/** Puts copies beside them, and returns their ids. */
export function copyBlocks(ids: string[]) {
  let fresh: string[] = [];
  change((b) => {
    const root = rootOf(b, ids[0]);
    fresh = copyAll(b, layout(b, root), root, ids);
  });
  return fresh;
}
export function duplicate(id: string) {
  const [fresh] = copyBlocks([id]);
  if (now().panel) return jump(fresh);
  go(fresh);
  reveal(scene().get(fresh)!);
  undoToast('Block duplicated');
}
/** Puts them into another block, or on the board itself, in a free place. */
export function moveInto(ids: string[], parent: string | null) {
  change((b) => {
    const root = rootOf(b, ids[0]);
    placeAll(b, layout(b, root), root, ids, parent);
  });
  if (ids.length === 1) return jump(ids[0]);
  if (parent) go(parent);
  else set({ root: null, task: null });
  closePanel();
  undoToast(`${ids.length} blocks moved to ${parent ? nameOf(S.board, parent) : S.board.name}`);
}
/** Moves them a little, each in its own place. */
export function nudge(ids: string[], dx: number, dy: number) {
  change((b) => dropAll(b, scene(), now().root, ids, { dx, dy, into: null, stay: true }), 'nudge ' + ids.join(' '));
}
/** Links them to one block. Of several, those already linked to it are left as they are. */
export function linkBlocks(from: string[], to: string) {
  const joined = (id: string) =>
      S.board.links.some((l) => (l.from === id && l.to === to) || (l.from === to && l.to === id)),
    ids = from.filter((id) => id !== to && (from.length === 1 || !joined(id)));
  let made = '';
  change((b) => {
    for (const id of ids) made = addLink(b, id, to).id;
  });
  if (from.length === 1) return tapLink(made, true);
  select(to);
  if (ids.length) undoToast(`${plural(ids.length, 'link')} to ${nameOf(S.board, to)}`);
  else toast('They are all linked to it already');
}
/** Gives a block a map of its own, and goes there. */
export function makeSubgraph(id: string) {
  change((b) => toSubgraph(b, id));
  enter(id);
}
/** Turns a subgraph back into an ordinary block that shows its contents in place. */
export function flatten(id: string) {
  change((b) => fromSubgraph(b, id));
  jump(id);
}
/** Copies a saved board in as a subgraph: into a block, or into a new one. */
export function insertBoard(src: Board, into: string | null) {
  const id = into ?? newId(S.board),
    { x, y } = middle();
  change((b) => {
    if (!into)
      b.blocks.push(
        blank(id, {
          color: randomColor(b.blocks),
          parent: now().root,
          x: Math.round(x - WIDTH / 2),
          y: Math.round(y - 40),
        }),
      );
    insert(b, src, id);
  });
  set({ sel: id, panel: null });
  centre(id);
  undoToast(`${src.name} is now inside ${nameOf(S.board, id)}`);
}
export function tidy() {
  change((b) => arrange(b, now().root));
  fit();
}
export function foldAll(open: boolean) {
  change((b) => {
    for (const x of b.blocks) if (!x.graph && kidsOf(b, x.id).length) x.open = open;
    if (open) for (const x of b.blocks) if (!kidsOf(b, x.id).length) reflow(b, x.id);
  });
  fit();
}
/** Arranges the board once, as one undo. Later edits are never rearranged. */
export function setStructure(structure: Structure) {
  if (structure === S.board.structure) return;
  change((b) => {
    b.structure = structure;
    arrange(b);
  });
  fit();
  undoToast(`Arranged as ${STRUCTURE_HINTS[structure].label.toLowerCase()}`);
}

type Place = [id: string, parent: string | null, x: number, y: number];
const places = (b: Board) => b.blocks.map((x): Place => [x.id, x.parent, x.x, x.y]),
  same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Where blocks stood at each level of detail, valid while nobody moves them.
let memory: { board?: string; left?: Place[]; at: Partial<Record<Detail, Place[]>> } = { at: {} };
export function setDetail(level: Detail) {
  const was = S.board;
  if (was.detail === level) return;
  if (memory.board !== was.id || !same(memory.left, places(was))) memory = { board: was.id, at: {} };
  memory.at[was.detail] = places(was);
  const back = new Map(memory.at[level]?.map((p) => [p[0], p]));
  change((b) => {
    b.detail = level;
    for (const x of b.blocks) {
      const p = back.get(x.id);
      if (p && p[1] === x.parent) [, , x.x, x.y] = p;
    }
    settle(b); // bigger cards push their neighbours aside
  });
  memory.left = places(S.board);
  fit();
}
