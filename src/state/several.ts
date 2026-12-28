// Choosing several blocks, by drawing a box or by taps, and what can be done with them.
import { giveKind } from '../core/projects';
import { must, randomColor, reflowAll } from '../core/layout';
import {
  arrowsWith,
  boxOf,
  caughtBy,
  copyAll,
  dropAll,
  groupAll,
  insideOf,
  placeAll,
  removeAll,
  topsOf,
} from '../core/several';
import { change, newId, S } from '../core/store';
import type { Block, Board, Box, RectMap } from '../core/types';
import { reveal, scene } from '../map/camera';
import { blank, editBlock, plural, select, undoToast } from './actions';
import { ui } from './ui';

const now = ui.getState,
  set = ui.setState;
export const startPicking = (ids: string[] = []) =>
  set({ picked: new Set(ids), sel: null, link: null, linking: null, drawing: null, panel: null, toast: null });
export const stopPicking = () => set({ picked: null, ...(now().panel?.name === 'several' ? { panel: null } : {}) });
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
export const pick = (picked: Set<string>) => {
  const was = now().picked;
  if (was && !same(was, picked)) set({ picked });
};
export function togglePick(id: string) {
  const next = new Set(now().picked);
  if (!next.delete(id)) next.add(id);
  pick(next);
}
/** What the box takes in, on top of what was chosen before. */
export const pickIn = (area: Box, before: Set<string>) => pick(new Set([...before, ...caughtBy(scene(), area)]));
export const pickAll = () => startPicking([...scene()].filter(([, r]) => r.visible && !r.depth).map(([id]) => id));
/** The chosen blocks, without those inside others that are chosen too. */
export const tops = () => topsOf(S.board, now().picked ?? []);
/** Whether a block is one of the chosen, or inside one. */
export const isPicked = (id: string) => !!now().picked?.size && insideOf(S.board, tops()).has(id);
export const pickedArrows = () => arrowsWith(S.board, scene(), now().root, tops());

function edit(fn: (b: Board, map: RectMap, root: string | null, ids: string[]) => void, key = '') {
  const ids = tops();
  if (ids.length) change((b) => fn(b, scene(), now().root, ids), key);
}
export const drop = (move: Parameters<typeof dropAll>[4]) =>
  edit((b, map, root, ids) => dropAll(b, map, root, ids, move));
export const nudgePicked = (dx: number, dy: number) =>
  edit((b, map, root, ids) => dropAll(b, map, root, ids, { dx, dy, into: null, stay: true }), 'nudge several');
export function duplicatePicked() {
  let fresh: string[] = [];
  edit((b, map, root, ids) => (fresh = copyAll(b, map, root, ids)));
  if (!fresh.length) return;
  pick(new Set(fresh)); // the copies are what is moved next
  const at = boxOf(scene(), fresh);
  if (at) reveal(at);
  undoToast(`${plural(fresh.length, 'block')} duplicated`);
}
export function deletePicked() {
  const n = insideOf(S.board, tops()).size;
  if (!n) return;
  edit(removeAll);
  stopPicking();
  undoToast(`${plural(n, 'block')} deleted`);
}
export function movePicked(parent: string | null) {
  edit((b, map, root, ids) => placeAll(b, map, root, ids, parent));
  if (parent) select(parent);
}
/** In a new block, which wants a name next. */
export function groupPicked() {
  const id = newId(S.board);
  edit((b, map, root, ids) => groupAll(b, map, ids, blank(id, { color: randomColor(b.blocks), parent: root })));
  select(id);
  editBlock(id, true);
}
/** Changes every chosen block itself, but not what is inside. */
export function eachPicked(fn: (it: Block, b: Board) => void, key = '') {
  const ids = [...(now().picked ?? [])];
  if (!ids.length) return;
  change((b) => {
    for (const id of ids) fn(must(b, id), b);
    reflowAll(b, ids);
  }, key);
}
export const setKinds = (kind: string) =>
  eachPicked((it, b) => {
    it.kind = kind;
    giveKind(b, it);
  });
