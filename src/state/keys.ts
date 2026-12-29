// Shortcuts for a keyboard. Everything here can also be done by touch.
import { rootOf } from '@mindmapper/format';
import { redo, S, undo } from '../core/store';
import { middle } from '../map/camera';
import { listKey } from '../views/list';
import { viewKey } from '../views/state';
import { closePanel, openPanel } from './messages';
import { createAt, duplicate, nudge, removeBlocks } from './edits';
import { endShow, endWalk, startWalk, stepShow } from './walking';
import { endTask, enter, select } from './moving';
import { closeAtlas, showBoard } from './projects';
import { duplicatePicked, pickAll, togglePick, tops } from './several';
import { cancelShape, finishShape, removeDot, undoDot } from './shape';
import { ui } from './ui';

const NUDGE: Record<string, [x: number, y: number] | undefined> = {
  ArrowLeft: [-12, 0],
  ArrowRight: [12, 0],
  ArrowUp: [0, -12],
  ArrowDown: [0, 12],
};
/** Leaves one thing at a time, the innermost first. */
function escape() {
  const { task, panel, sel, link, root } = ui.getState();
  if (panel) closePanel();
  else if (task) endTask();
  else if (sel || link) select(null);
  else if (root) enter(rootOf(S.board, root));
}
function atlasKey(e: KeyboardEvent) {
  if (e.key === 'Escape') return ui.getState().panel ? closePanel() : closeAtlas();
  const at = e.target as Element,
    board = at.closest<HTMLElement>('[data-id]')?.dataset.id;
  if (at.closest('input,textarea,select')) return;
  if (board && (e.key === 'Enter' || e.key === ' ')) showBoard(board);
  else if (e.key === '/') openPanel({ name: 'boards', find: true });
  else return;
  e.preventDefault();
}
function key(e: KeyboardEvent) {
  if (viewKey(e)) return;
  const { walk, task, sel, atlas, show } = ui.getState();
  if (task?.name === 'shape') {
    const on = e.target instanceof HTMLButtonElement;
    if (e.key === 'Escape') cancelShape();
    else if (e.key === 'Enter' && !on) finishShape();
    else if (e.key === 'Delete' || e.key === 'Backspace') removeDot();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undoDot();
    else return;
    return e.preventDefault();
  }
  if (walk) {
    if (e.key === 'Escape') endWalk();
    return;
  }
  if (show) {
    const on = e.target instanceof HTMLButtonElement; // Enter and Space press it
    if (e.key === 'Escape') endShow();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown' || (!on && (e.key === ' ' || e.key === 'Enter')))
      stepShow(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') stepShow(-1);
    else return;
    return e.preventDefault();
  }
  if (atlas) return ui.getState().list ? listKey(e) : atlasKey(e);
  if (e.key === 'Escape') return escape();
  const at = e.target as Element;
  if (at.closest('input,textarea,select')) return;
  const block = at.closest<HTMLElement>('[data-id]')?.dataset.id,
    by = NUDGE[e.key],
    // what an edit is about
    picking = task?.name === 'pick',
    ids = picking ? tops() : sel ? [sel] : [];
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'a' && k !== 'f' && !(k === 'd' && ids.length)) return;
    e.preventDefault();
    if (k === 'a') return pickAll();
    if (k === 'f') return openPanel({ name: 'find' });
    if (k === 'd') return picking ? duplicatePicked() : duplicate(ids[0]);
    return e.shiftKey ? redo() : undo();
  }
  if (block && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    if (picking) return togglePick(block);
    if (task) return;
    select(block);
    return openPanel({ name: 'block', id: block, focus: true });
  }
  if (at.closest('button')) return;
  let run: (() => void) | undefined;
  if (ids.length && (e.key === 'Delete' || e.key === 'Backspace')) run = () => removeBlocks(ids);
  else if (ids.length && by) run = () => nudge(ids, ...by);
  else if (e.key === 'w') run = () => startWalk(sel);
  else if (e.key === 'c') run = () => openPanel({ name: 'capture' });
  else if (e.key === '/') run = () => openPanel({ name: 'boards', find: true });
  else if (e.key === 'n') run = () => createAt(middle());
  if (!run) return;
  e.preventDefault();
  run();
}
export const startKeys = () => addEventListener('keydown', key);
