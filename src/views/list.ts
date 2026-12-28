// A project's list of blocks: what it shows, and typing in place. What is typed is kept when the cell is left.
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import {
  addRow,
  allRows,
  pickRows,
  rowKey,
  setCell,
  unsetCell,
  type Filter,
  type Row,
  type Step,
} from '../core/blocklist';
import { low, valueOf, type Column } from '../core/cells';
import { fieldName } from '../core/formats';
import { find } from '../core/layout';
import { project } from '../core/projects';
import { edit as at, get, list, put } from '../core/store';
import type { Block } from '../core/types';
import { $ } from '../dom';
import { jump, toast } from '../state/actions';
import { openAtlas, projectsChanged, showBoard } from '../state/projects';
import { ui, type ProjectPage } from '../state/ui';
import { PAGE } from './state';

export interface Editing {
  key: string;
  col: Column;
}
interface ListState extends Filter {
  project: string | null;
  page: number;
  /** The rows by key. They keep their place while cells are typed in. */
  order: string[];
  edit: Editing | null;
  text: string;
  steps: Step[];
  /** Columns added by hand, which no block has yet. */
  extra: string[];
  /** The board the last block was added to. */
  last: string;
  /** Naming a new column. */
  adding: boolean;
  /** Goes up when the list should start from the top again. */
  tops: number;
}
const start: Omit<ListState, 'project' | 'tops'> = {
  query: '',
  kind: null,
  sort: null,
  page: 0,
  order: [],
  edit: null,
  text: '',
  steps: [],
  extra: [],
  last: '',
  adding: false,
};
export const useList = create<ListState>()(() => ({ ...start, project: null, tops: 0 }));
const now = useList.getState,
  set = useList.setState;

export function showRows(patch: Partial<Filter> = {}) {
  endCell();
  const next = { ...now(), ...patch },
    p = project(next.project),
    rows = p ? allRows(p, list()) : [],
    // a kind that no block has any more would leave an empty list with no way out
    kind = rows.some((r) => low(r.b.kind.trim()) === low(next.kind)) ? next.kind : null;
  set({ ...patch, kind, page: 0, tops: now().tops + 1, order: pickRows(rows, { ...next, kind }).map((r) => r.key) });
}
export function turnTo(page: number) {
  endCell();
  set({ page, tops: now().tops + 1 });
}
const COLS = 'blockplan.viewcols.project.';
function extraOf(id: string): string[] {
  try {
    const got: unknown = JSON.parse(get(COLS + id) ?? '[]');
    return Array.isArray(got) ? got.map(String) : [];
  } catch {
    return [];
  }
}
export function askColumn(adding: boolean) {
  endCell();
  flushSync(() => set({ adding }));
}
/** Adds a column, or goes to the one there is. False when the text is no name. */
export function addColumn(text: string, have: [Column, string][]) {
  const name = fieldName(text),
    { project: id, extra, order, page } = now(),
    old = have.find(([c]) => low(c) === 'f:' + low(name));
  if (!name) return false;
  if (!old) {
    set({ extra: [...extra, name] });
    put(COLS + id, JSON.stringify([...extra, name]));
  }
  if (order[page * PAGE]) startCell(order[page * PAGE], old ? old[0] : 'f:' + name);
  set({ adding: false });
  return true;
}
/** A new block on one of the boards, shown at the end of the list whatever is filtered. */
export function addBlock(board: string, title: string, kind: string) {
  const step = addRow(board, title, kind);
  if (step) {
    const order = [...now().order, rowKey(board, step.block)];
    set({ order, last: board, steps: [...now().steps, step], page: Math.floor((order.length - 1) / PAGE) });
  }
  projectsChanged(!!step);
  return !!step;
}
/** Coming back to the same project finds the list as it was left. */
export function openList(id: string, page: ProjectPage = 'blocks') {
  if (!project(id)) return openAtlas(id);
  if (now().project !== id) set({ ...start, project: id, extra: extraOf(id) });
  const { page: at } = now();
  showRows();
  set({ page: Math.min(at, Math.max(0, Math.ceil(now().order.length / PAGE) - 1)), steps: [] });
  openAtlas(id, page);
}
export function closeList() {
  endCell();
  ui.setState({ list: false, panel: null, toast: null });
}
export function openCard({ board, b }: Row) {
  endCell();
  if (showBoard(board.id)) jump(b.id);
}

const split = (key: string) => key.split('/') as [board: string, block: string];
function read(key: string, col: Column) {
  const [board, block] = split(key);
  let b: Block | undefined;
  at(board, (x) => (b = find(x, block)), true);
  return b && valueOf({ links: [] }, b, col);
}
export const typeText = (text: string) => set({ text: text.replace(/\n/g, ' ') });
/** Keeps what was typed. If it cannot be saved, the cell stays open with the text in it. */
export function endCell() {
  const { edit, text, steps } = now();
  if (!edit) return;
  set({ edit: null });
  const step = setCell(...split(edit.key), edit.col, text);
  if (step) set({ steps: [...steps, step] });
  if (step === false) {
    if (read(edit.key, edit.col) === undefined) return toast('That block is no longer there.');
    set({ edit });
  }
  if (step !== null) projectsChanged(!!step);
}
export function dropCell() {
  set({ edit: null });
}
/** The focus waits in a spare box while the cell is drawn, so a phone keeps its keyboard up. */
export function startCell(key: string, col: Column, page = now().page) {
  endCell();
  if (now().edit) return;
  const text = read(key, col);
  if (text === undefined) return;
  $('v-keep')?.focus({ preventScroll: true });
  flushSync(() => set({ edit: { key, col }, text, page }));
}
/** To the cell `dx` columns and `dy` rows away, over the end of a row into the next. */
export function stepCell({ key, col }: Editing, cols: Column[], dx: number, dy: number) {
  const { order } = now(),
    i = cols.findIndex((c) => low(c) === low(col)) + dx,
    r = order.indexOf(key) + dy + (i < 0 ? -1 : i >= cols.length ? 1 : 0);
  if (r < 0 || r >= order.length) endCell();
  else startCell(order[r], cols[(i + cols.length) % cols.length], Math.floor(r / PAGE));
}
export function undoCell() {
  endCell();
  const { steps, order } = now(),
    step = steps.at(-1);
  if (!step) return;
  set({ steps: steps.slice(0, -1) });
  if (!unsetCell(step)) return toast('That block was changed since, so this can no longer be undone.');
  projectsChanged();
  const i = order.indexOf(rowKey(step.board, step.block));
  if (i >= 0) set({ page: Math.floor(i / PAGE) });
}
/** Keys while the list is open. */
export function listKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (ui.getState().panel) ui.setState({ panel: null });
    else if (now().adding) set({ adding: false });
    else if (now().edit) dropCell();
    else closeList();
  } else if (
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    low(e.key) === 'z' &&
    !(e.target as Element).closest('input,textarea')
  ) {
    e.preventDefault();
    undoCell();
  }
}
