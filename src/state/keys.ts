// Shortcuts for a keyboard. Everything here can also be done by touch.
import { must, reflow, rootOf } from '../core/layout';
import { change, redo, S, undo } from '../core/store';
import { middle } from '../map/camera';
import { listKey } from '../views/list';
import { viewKey } from '../views/state';
import {
  closePanel,
  createAt,
  duplicate,
  endShow,
  endWalk,
  enter,
  openPanel,
  removeBlock,
  select,
  startWalk,
  stepShow,
} from './actions';
import { closeAtlas, showBoard } from './projects';
import { deletePicked, duplicatePicked, nudgePicked, pickAll, stopPicking, togglePick } from './several';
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
  const { linking, drawing, picked, panel, sel, link, root } = ui.getState();
  if (drawing) ui.setState({ drawing: null });
  else if (linking) ui.setState({ linking: null });
  else if (panel) closePanel();
  else if (picked) stopPicking();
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
  const { walk, linking, picked, sel, atlas, show, shaping } = ui.getState();
  if (shaping) {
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
    nudge = NUDGE[e.key];
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'a' && !(k === 'd' && (sel || picked?.size))) return;
    e.preventDefault();
    if (k === 'a') return pickAll();
    if (k === 'd') return picked ? duplicatePicked() : duplicate(sel!);
    return e.shiftKey ? redo() : undo();
  }
  if (block && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    if (picked) return togglePick(block);
    if (linking) return;
    select(block);
    return openPanel({ name: 'block', id: block, focus: true });
  }
  if (at.closest('button')) return;
  let run: (() => void) | undefined;
  if (picked) {
    if (e.key === 'Delete' || e.key === 'Backspace') run = deletePicked;
    else if (nudge) run = () => nudgePicked(...nudge);
  } else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) run = () => removeBlock(sel);
  else if (e.key === 'w') run = () => startWalk(sel);
  else if (e.key === 'c') run = () => openPanel({ name: 'capture' });
  else if (e.key === '/') run = () => openPanel({ name: 'boards', find: true });
  else if (e.key === 'n') run = () => createAt(middle());
  else if (sel && nudge)
    run = () =>
      change((b) => {
        const it = must(b, sel);
        it.x += nudge[0];
        it.y += nudge[1];
        reflow(b, sel);
      }, 'nudge' + sel);
  if (!run) return;
  e.preventDefault();
  run();
}
export const startKeys = () => addEventListener('keydown', key);
