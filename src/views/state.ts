// Outline and table: the same board as text, for reading and editing a lot of data on a small screen.
// This file holds what they are showing and how typing in place works; the components only draw it.
import { get, put } from '../core/storage';
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import {
  fieldColumns,
  fieldOf,
  matches,
  setValue,
  sortRows,
  textOf,
  valueOf,
  type Column,
  type Sort,
} from '../core/cells';
import { fieldName, low } from '../core/words';
import { goesWith } from '../core/links';
import { giveKind } from '../core/projects';
import { find, kidsOf, must, within } from '../core/tree';
import { freeSpot, reflow } from '../core/spacing';
import { GAP, layout } from '../core/layout';
import { randomColor } from '../core/palette';
import * as store from '../core/store';
import { S } from '../core/store';
import type { Block, Board, Content } from '../core/types';
import { $ } from '../dom';
import { centre, middle } from '../map/camera';
import { blank as makeBlock } from '../core/blank';
import { go, jump } from '../state/moving';
import { ui } from '../state/ui';

export const PAGE = 40;
export type Tab = 'outline' | 'table' | 'dates' | 'timeline';
const isTab = (t: string | null): t is Tab => t === 'outline' || t === 'table' || t === 'dates' || t === 'timeline';
/** The cell being typed in; `had` is whether the field existed. */
export interface Edit {
  id: string;
  col: Column;
  had: boolean;
}
interface ViewState {
  tab: Tab;
  query: string;
  kind: string | null;
  page: number;
  sort: Sort | null;
  /** The table's rows. They keep their place while cells are typed in; only sorting, filtering or outside changes move them. */
  order: string[];
  /** Columns added by hand, which no block has yet. */
  extra: string[];
  /** The block to come back to on the map. */
  last: string | null;
  /** The outline row whose actions are open, and the rows folded shut. */
  menu: string | null;
  folded: Set<string>;
  /** Naming a new column. */
  adding: boolean;
  edit: Edit | null;
  /** A row made here and not named yet: dropped if it stays empty. */
  blank: string | null;
  said: string | null;
  /** Goes up when the list should start from the top again. */
  tops: number;
  /** The field that dates are read from, when one was picked. */
  date: string | null;
}
const start = (): Omit<ViewState, 'tab' | 'extra'> => ({
  query: '',
  kind: null,
  page: 0,
  sort: null,
  order: [],
  last: null,
  menu: null,
  folded: new Set(),
  adding: false,
  edit: null,
  blank: null,
  said: null,
  tops: 0,
  date: null,
});
export const useView = create<ViewState>()(() => ({ ...start(), tab: 'outline', extra: [] }));
const now = useView.getState,
  set = useView.setState,
  blockAt = (id: string | null) => find(S.board, id);

let mine = false;
/** Edits made here leave the rows where they are; anything else that changes the board sorts them again. */
function change(fn: (b: Board) => void, key?: string) {
  mine = true;
  try {
    store.change(fn, key);
  } finally {
    mine = false;
  }
}
store.onChange(() => {
  if (!ui.getState().views || mine) return;
  const { edit } = now();
  if (edit && !blockAt(edit.id)) set({ edit: null });
  reorder();
});
/** Works out the table's rows, with anything new to show. */
function reorder(patch: Partial<ViewState> = {}) {
  const { kind: k, query, sort, page } = { ...now(), ...patch },
    { board } = S,
    kind = k && board.blocks.some((b) => b.kind === k) ? k : null,
    list = board.blocks.filter((b) => (!kind || b.kind === kind) && matches(b, query));
  if (sort) {
    const { col, dir } = sort;
    sortRows(list, dir, (b) => textOf(board, b, col));
  }
  const last = Math.max(0, Math.ceil(list.length / PAGE) - 1);
  set({ ...patch, kind, order: list.map((b) => b.id), page: Math.min(page, last) });
}
const top = () => ({ tops: now().tops + 1 });

/* Coming and going */
export function openViews(from: string | null = null) {
  const kept = get('blockplan.viewtab');
  let extra: unknown;
  try {
    extra = JSON.parse(get('blockplan.viewcols.' + S.board.id) ?? '[]');
  } catch {}
  reorder({
    ...start(),
    tab: isTab(kept) ? kept : 'outline',
    extra: Array.isArray(extra) ? extra.map(String) : [],
    last: from,
  });
  ui.setState({ views: true, panel: null, task: null });
  put('blockplan.viewing', S.board.id);
}
/** Back to the map: with the card of `card` open, or at the block last worked on. */
export function closeViews(card?: string) {
  endEdit();
  const { last } = now();
  ui.setState({ views: false });
  put('blockplan.viewing', '');
  if (card) return jump(card);
  if (!last || !blockAt(last)) return;
  go(last);
  centre(last);
}
export function undoHere(back = store.undo) {
  endEdit();
  back();
}
let sayT: ReturnType<typeof setTimeout>;
/** Runs something for the whole board, and says so with a way back. */
export function forBoard(text: string, run: () => void) {
  endEdit();
  run();
  set({ said: text + ' done' });
  clearTimeout(sayT);
  sayT = setTimeout(hush, 5000);
}
export const hush = () => set({ said: null });

/* What is shown */
export function show(patch: Partial<Pick<ViewState, 'tab' | 'kind' | 'query' | 'sort' | 'page' | 'folded' | 'date'>>) {
  if (!('query' in patch)) endEdit();
  if (patch.tab) put('blockplan.viewtab', patch.tab);
  if ('folded' in patch) set(patch);
  else if ('page' in patch) set({ ...patch, ...top() });
  else reorder({ page: 'tab' in patch ? now().page : 0, menu: null, ...top(), ...patch });
}
export function toggle(id: string) {
  const folded = new Set(now().folded);
  if (!folded.delete(id)) folded.add(id);
  show({ folded });
}
export function openMenu(id: string) {
  endEdit();
  set({ menu: now().menu === id ? null : id, last: id });
}
export const askColumn = (adding: boolean) => {
  endEdit();
  flushSync(() => set({ adding }));
};
export function columns(board: Board, { order, extra, edit }: Pick<ViewState, 'order' | 'extra' | 'edit'>) {
  const blocks = new Map(board.blocks.map((b) => [b.id, b])),
    typing = edit?.col.startsWith('f:') ? [edit.col.slice(2)] : [];
  const fields = fieldColumns(
    order.map((id) => blocks.get(id)).filter((b) => b !== undefined),
    [],
    [...extra, ...typing],
  );
  return [['title', 'Name'], ['kind', 'Kind'], ...fields, ['links', 'Links']] as [col: Column, name: string][];
}
/** Adds a column, or goes to the one there is. False when the text is no name. */
export function addColumn(text: string) {
  const name = fieldName(text);
  if (!name) return false;
  const have = columns(S.board, now()).find((c) => c[0].startsWith('f:') && low(c[1]) === low(name));
  if (!have) {
    const extra = [...now().extra, name];
    set({ extra });
    put('blockplan.viewcols.' + S.board.id, JSON.stringify(extra));
  }
  const id = now().order[now().page * PAGE];
  if (id) startEdit(id, 'f:' + (have ? have[1] : name));
  set({ adding: false });
  return true;
}

/* Typing in place */
/** Shows a new cell to type in. The focus waits in a spare box meanwhile, so a phone keeps its keyboard up. */
function moveTo(patch: Partial<ViewState>) {
  $('v-keep')?.focus({ preventScroll: true });
  flushSync(() => set(patch));
}
export function type({ id, col }: Edit, text: string) {
  change(
    (b) => {
      setValue(must(b, id), col, text.replace(/\n/g, ' '));
      reflow(b, id);
    },
    'cell' + id + (now().blank === id ? '' : col),
  );
}
/** Tidies what was typed; a new row left empty goes away again. */
export function endEdit() {
  const { edit, blank, order, last } = now();
  if (!edit) return;
  const { id, col, had } = edit,
    it = blockAt(id);
  set({ edit: null });
  if (!it) return;
  if (blank === id) {
    set({ blank: null });
    if (!it.title.trim() && !it.kind && !it.note && !it.fields.length && !kidsOf(S.board, id).length) {
      change((b) => {
        b.blocks = b.blocks.filter((x) => x.id !== id);
        b.links = b.links.filter((l) => !goesWith(l, new Set([id])));
      }, 'cell' + id);
      set({ order: order.filter((x) => x !== id), last: last === id ? null : last });
      return;
    }
  }
  const key = 'cell' + id + col,
    kindTyped = col === 'kind' && store.keepStep(key);
  change((b) => {
    const x = must(b, id),
      v = valueOf(b, x, col).replace(/\s+/g, ' ').trim();
    setValue(x, col, v);
    if (kindTyped) giveKind(b, x);
    if (col.startsWith('f:') && !v && !had) x.fields = x.fields.filter((f) => low(f.name) !== low(col.slice(2)));
    reflow(b, id);
  }, key);
}
export function startEdit(id: string, col: Column, page = now().page) {
  endEdit();
  const b = blockAt(id);
  if (b) moveTo({ page, last: id, edit: { id, col, had: col.startsWith('f:') && !!fieldOf(b, col.slice(2)) } });
}
/** To the cell `dx` columns and `dy` rows away, over the end of a row into the next. */
export function nextCell({ id, col }: Edit, dx: number, dy: number) {
  const { order } = now(),
    cols = columns(S.board, now())
      .map((c) => c[0])
      .filter((c) => c !== 'links');
  let c = cols.findIndex((k) => low(k) === low(col)) + dx,
    r = order.indexOf(id) + dy;
  if (c < 0) {
    c = cols.length - 1;
    r--;
  }
  if (c >= cols.length) {
    c = 0;
    r++;
  }
  if (r < 0 || r >= order.length) endEdit();
  else startEdit(order[r], cols[c], Math.floor(r / PAGE));
}

/* Moving and adding */
/** Gives a block a free place in its new parent. */
function place(b: Board, id: string, parent: string | null, x = 0, y = 0) {
  const it = must(b, id),
    m = layout(b).get(id)!;
  if (parent && within(b, parent, id)) return false;
  const at = freeSpot({ ...b, blocks: b.blocks.filter((k) => k !== it) }, parent, m.w, m.h, x, y);
  Object.assign(it, { parent, x: at.x, y: at.y });
  reflow(b, id);
  return true;
}
const after = (b: Content, it: Block, other: Block, before = false) => {
  b.blocks.splice(b.blocks.indexOf(it), 1);
  b.blocks.splice(b.blocks.indexOf(other) + (before ? 0 : 1), 0, it);
};
/** The block `d` places before or after this one, in the same parent. */
export function beside(board: Content, id: string, d: 1 | -1): Block | undefined {
  const all = kidsOf(board, must(board, id).parent);
  return all[all.findIndex((b) => b.id === id) + d];
}
function act(id: string, fn: (b: Board) => void, typing: boolean) {
  if (!typing) endEdit();
  if (!blockAt(id)) return;
  set({ last: id });
  change(fn);
}
export function indent(id: string, typing = false) {
  const p = beside(S.board, id, -1);
  if (!p) return;
  const folded = new Set(now().folded);
  if (folded.delete(p.id)) set({ folded });
  act(
    id,
    (b) => {
      const it = must(b, id);
      if (!place(b, id, p.id)) return;
      b.blocks.splice(b.blocks.indexOf(it), 1);
      b.blocks.push(it);
    },
    typing,
  );
}
export function outdent(id: string, typing = false) {
  const p = blockAt(must(S.board, id).parent);
  if (!p) return;
  act(
    id,
    (b) => {
      const it = must(b, id),
        box = must(b, p.id),
        m = layout(b).get(p.id)!;
      if (place(b, id, box.parent, box.x + m.w + GAP, box.y)) after(b, it, box);
    },
    typing,
  );
}
export function shift(id: string, d: 1 | -1) {
  const o = beside(S.board, id, d);
  if (o) act(id, (b) => after(b, must(b, id), must(b, o.id), d < 0), false);
}
export function addBelow(id: string | null) {
  const ref = blockAt(id);
  endEdit();
  const n = store.newId(S.board),
    { tab, kind, order } = now();
  change((b) => {
    const r = ref && find(b, ref.id),
      c = r ? { x: r.x, y: r.y + layout(b).get(r.id)!.h + GAP } : middle(),
      it = makeBlock(n, { kind: (tab === 'table' && kind) || '', color: randomColor(b.blocks) });
    giveKind(b, it);
    b.blocks.push(it);
    place(b, n, r ? r.parent : ui.getState().root, Math.round(c.x), Math.round(c.y));
    if (r) after(b, it, r);
  }, 'cell' + n);
  moveTo({
    blank: n,
    last: n,
    edit: { id: n, col: 'title', had: false },
    menu: null,
    ...(tab === 'table' ? { order: [...order, n], page: Math.floor(order.length / PAGE) } : {}),
  });
}

/** Keys while the views are open. Returns true when the board behind must not see them. */
export function viewKey(e: KeyboardEvent) {
  if (!ui.getState().views) return false;
  if (e.key === 'Escape') {
    if (now().edit) endEdit();
    else if (now().adding) set({ adding: false });
    else closeViews();
  } else if ((e.ctrlKey || e.metaKey) && low(e.key) === 'z' && !(e.target as Element).closest('input,textarea')) {
    e.preventDefault();
    undoHere(e.shiftKey ? store.redo : store.undo);
  }
  return true;
}
