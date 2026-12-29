// Getting around: selecting, opening and going to blocks, links and boards.
import * as store from '../core/store';
import { put } from '../core/storage';
import { change, S } from '../core/store';
import { reflow } from '../core/spacing';
import { find, must, rootOf } from '../core/tree';
import type { Ref } from '../core/types';
import { centre, fit, restore } from '../map/camera';
import { doing, ui, type Task } from './ui';
import { openPanel, toast, closePanel } from './messages';

const set = ui.setState,
  now = ui.getState;

export function setTint(tint: string | null) {
  put('blockplan.tint.' + S.board.id, tint ?? '');
  set({ tint });
}

/* Moving around */
export const select = (sel: string | null) => set({ sel, link: null, task: null });
/** Starts something on the map, which ends what was going on there. */
export const start = (task: Task, sel: string | null = null) =>
  set({ task, sel, link: null, panel: null, toast: null });
export const endTask = () => set({ task: null });
/** Shows a block on the map, opening whatever hides it. */
export function go(id: string) {
  set({ root: rootOf(S.board, id), sel: id, link: null, task: null });
  change((b) => {
    for (let p = find(b, must(b, id).parent); p && !p.graph; p = find(b, p.parent))
      if (p.open === false) {
        p.open = true;
        reflow(b, p.id);
      }
  });
}
export function editBlock(id: string, focus = false) {
  openPanel({ name: 'block', id, focus });
  centre(id);
}
export function addNext(start: string) {
  openPanel({ name: 'next', start });
  centre(start);
}
export function jump(id: string) {
  go(id);
  editBlock(id);
}
export function enter(root: string | null) {
  const sorting = now().panel?.name === 'sort';
  // a link may lead to another canvas, so that goes on
  set({ root, sel: null, link: null, task: doing('link'), toast: null, ...(sorting ? {} : { panel: null }) });
  if (sorting) fit();
  else restore();
}
export const GONE = 'The target of this shortcut no longer exists.';
/** Goes to where a ref points. A subgraph is entered, unless its own block is wanted; any other block is shown on the map. */
export function visit({ board, block }: Pick<Ref, 'board' | 'block'>, inside = true) {
  if (board !== S.board.id && !store.open(board)) return toast(GONE);
  set({ atlas: null });
  if (!block) return closePanel();
  const b = find(S.board, block);
  if (!b) return toast(GONE);
  if (b.graph && inside) return enter(block);
  closePanel();
  go(block);
  centre(block);
}
/** The next block tapped is linked from these. */
export const startLink = (from: string[]) => start({ name: 'link', from }, from.length === 1 ? from[0] : null);
export function tapLink(id: string, focus = false) {
  set({ link: id, sel: null, task: null });
  openPanel({ name: 'link', id, focus });
}
