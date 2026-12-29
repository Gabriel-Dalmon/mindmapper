// Keeps the screen true to the board: runs after every change to it, undo included.
import * as store from '../core/store';
import { onStored, PROJECT, get, put } from '../core/storage';
import { S } from '../core/store';
import { find, rootOf } from '../core/tree';
import type { Board } from '../core/types';
import { restore } from '../map/camera';
import { ui, type Panel, type Task } from './ui';
import { toast } from './messages';

const set = ui.setState,
  now = ui.getState;

function follow() {
  const board = S.board;
  if (now().board !== board.id) {
    set({
      board: board.id,
      root: get('blockplan.root.' + board.id) || null,
      sel: null,
      link: null,
      task: null,
      lift: null,
      aim: null,
      atlas: null,
      show: null,
      tint: get('blockplan.tint.' + board.id) || null,
    });
    clean(board);
    return restore();
  }
  if (clean(board)) restore();
  if (!store.saved) toast('This browser is not saving. Back up before you leave.');
}
/** What is left of a task on this board, or null when what it was about is gone. */
function still(board: Board, task: Task): Task | null {
  const here = (id: string | null | undefined) => !id || !!find(board, id);
  switch (task.name) {
    case 'link':
      return task.from.every(here) ? task : null;
    case 'arrow':
      return here(task.first?.id) ? task : null;
    case 'pick':
      return [...task.ids].every(here) ? task : { ...task, ids: new Set([...task.ids].filter(here)) };
    case 'shape':
      return here(task.id) && here(task.parent) && (!task.link || board.links.some((l) => l.id === task.link))
        ? task
        : null;
  }
}
/** Whether all that a panel is about is still there. */
function holds(board: Board, panel: Panel) {
  switch (panel.name) {
    case 'block':
    case 'point':
    case 'path':
    case 'compare':
      return !!find(board, panel.id);
    case 'moveOut':
      return panel.ids.every((id) => find(board, id));
    case 'link':
      return board.links.some((l) => l.id === panel.id);
    case 'next':
      return !!find(board, panel.start);
    case 'sort':
      return !!board.inbox.length;
    default:
      return true;
  }
}
/** Drops whatever points at something that is gone. True when the subgraph on screen was. */
function clean(board: Board) {
  const { root: was, sel, link, task, panel, walk, show } = now(),
    ids = show?.ids.filter((id) => find(board, id)),
    trail = walk?.filter((id) => find(board, id)).filter((id, i, all) => id !== all[i - 1]);
  let root = was;
  while (root && !find(board, root)?.graph) root = rootOf(board, root);
  if (walk && !trail?.length) put('blockplan.walking', '');
  set({
    root,
    walk: trail?.length ? trail : null,
    ...(show && ids!.length < show.ids.length
      ? { show: ids!.length ? { ids: ids!, at: Math.min(show.at, ids!.length - 1) } : null }
      : {}),
    sel: sel && find(board, sel) && rootOf(board, sel) === root ? sel : null,
    link: link && board.links.some((l) => l.id === link) ? link : null,
    task: task && still(board, task),
    panel: panel && holds(board, panel) ? panel : null,
  });
  return root !== was;
}

/** Call once, when the map is on the page. */
export function startFollowing() {
  store.onChange(follow);
  onStored((group) => group === PROJECT && set({ looks: now().looks + 1 })); // it says how kinds and links look
  ui.subscribe((s, was) => {
    if (s.root !== was.root && s.board === was.board) put('blockplan.root.' + s.board, s.root || '');
  });
  follow();
}
