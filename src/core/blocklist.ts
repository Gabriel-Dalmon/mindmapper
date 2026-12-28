// Every block of a project as one list, whichever board it is on.
import { fieldColumns, low, matches, setValue, sortRows, textOf, valueOf, type Column, type Sort } from './cells';
import { csv } from './formats';
import { bringPatterns, patternOf } from './kinds';
import { bounds, find, freeSpot, kidsOf, layout, randomColor, reflow } from './layout';
import { boardsIn, giveKind } from './projects';
import { edit, newId } from './store';
import { sumIn } from './totals';
import type { Block, Board, Content, Project } from './types';

export interface Row {
  key: string;
  board: Board;
  b: Block;
}
export interface Filter {
  query: string;
  kind: string | null;
  sort: Sort | null;
}
export const rowKey = (board: string, block: string) => board + '/' + block;
export const allRows = (p: Project, all: Board[]): Row[] =>
  boardsIn(p, all).flatMap((board) => board.blocks.map((b) => ({ key: rowKey(board.id, b.id), board, b })));
/** Boards may spell a kind differently, so capitals do not count. */
export function kindsOf(rows: Row[]) {
  const names = new Map<string, string>();
  for (const { b } of rows)
    if (b.kind.trim() && !names.has(low(b.kind.trim()))) names.set(low(b.kind.trim()), b.kind.trim());
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
export function pickRows(rows: Row[], { query, kind, sort }: Filter) {
  const list = rows.filter(({ b }) => (!kind || low(b.kind.trim()) === low(kind)) && matches(b, query));
  return sort ? sortRows(list, sort.dir, (r) => textOf(r.board, r.b, sort.col)) : list;
}
/** With one kind chosen, what that kind starts with is there to fill in even where no block has it yet. `more`: names of columns to have anyway. */
export function listColumns(p: Project, rows: Row[], kind: string | null, more: string[] = []) {
  const known: Pick<Content, 'kinds'> = { kinds: p.kinds };
  for (const board of new Set(rows.map((r) => r.board))) bringPatterns(known, board);
  const first = kind ? (patternOf(known, kind)?.fields ?? []) : [];
  const fields = fieldColumns(
      rows.map((r) => r.b),
      first,
      more,
    ),
    same: [Column, string] = ['kind', 'Kind']; // it says the same on every row then, so it makes way for the fields
  return [['title', 'Name'], ...(kind ? [...fields, same] : [same, ...fields])] as [col: Column, name: string][];
}

type Parts = Pick<Block, 'title' | 'kind' | 'fields' | 'color'>;
const partsOf = ({ title, kind, fields, color }: Block): Parts => structuredClone({ title, kind, fields, color });
const same = (a: Parts, b: Parts) => JSON.stringify(a) === JSON.stringify(b);
export interface Step {
  board: string;
  block: string;
  was: Parts;
  now: Parts;
  /** The block was made in this step. */
  made?: true;
}
/** Changes one value, on whichever board. Null when nothing changed, false when it could not be saved. */
export function setCell(board: string, block: string, col: Column, text: string): Step | null | false {
  const v = text.replace(/\s+/g, ' ').trim();
  let old: Block | undefined;
  if (!edit(board, (b) => (old = find(b, block)), true) || !old) return false;
  const was = partsOf(old),
    next = structuredClone(old);
  if (v === valueOf({ links: [] }, old, col)) return null;
  setValue(next, col, col.startsWith('f:') ? sumIn(v) : v);
  if (col === 'kind') edit(board, (b) => giveKind({ ...b }, next), true); // the board itself is only read here
  const step = { board, block, was, now: partsOf(next) };
  if (same(was, step.now)) return null;
  return put(step, step.now, col === 'kind') && step;
}
/** False when the block was changed since, or is gone. */
export function unsetCell(step: Step) {
  let is: Block | undefined;
  edit(step.board, (b) => (is = find(b, step.block)), true);
  if (!is || !same(partsOf(is), step.now)) return false;
  if (!step.made) return put(step, step.was);
  let free = !is.note && !is.detail && !is.refs;
  edit(
    step.board,
    (b) =>
      (free &&= !kidsOf(b, step.block).length && !b.links.some((l) => l.from === step.block || l.to === step.block)),
    true,
  );
  return free && edit(step.board, (b) => (b.blocks = b.blocks.filter((x) => x.id !== step.block)));
}
/** A new block below everything on a board, open or not. False when it could not be saved. */
export function addRow(board: string, title: string, kind: string): Step | false {
  let step: Step | undefined;
  const ok = edit(board, (b) => {
    const it: Block = {
      id: newId(b),
      title: title.replace(/\s+/g, ' ').trim(),
      kind: kind.replace(/[()]/g, '').trim(),
      note: '',
      detail: '',
      fields: [],
      color: randomColor(b.blocks),
      parent: null,
      x: 0,
      y: 0,
      open: true,
    };
    giveKind(b, it);
    const all = bounds(layout(b)),
      { w, h } = layout({ id: b.id, kinds: b.kinds, detail: b.detail, blocks: [it], links: [] }).get(it.id)!;
    if (all)
      Object.assign(it, freeSpot(b, null, w, h, Math.min(...kidsOf(b, null).map((k) => k.x)), all.y + all.h + 28));
    b.blocks.push(it);
    step = { board, block: it.id, was: partsOf(it), now: partsOf(it), made: true };
  });
  return !!ok && !!step && step;
}
const put = ({ board, block }: Step, parts: Parts, fresh = false) =>
  edit(board, (b) => {
    const it = find(b, block)!;
    Object.assign(it, structuredClone(parts));
    if (fresh) giveKind(b, it); // the board may learn what the kind looks like
    reflow(b, block);
  });

const FIXED = ['board', 'id', 'title', 'kind', 'note'];
type Columns = [col: Column, name: string][];
const fieldsOf = (cols: Columns) => cols.filter(([c]) => c.startsWith('f:'));
export const listCSV = (rows: Row[], cols: Columns) =>
  csv([
    [...FIXED, ...fieldsOf(cols).map(([, n]) => (FIXED.includes(low(n)) ? `${n} (field)` : n))],
    ...rows.map((r) => [
      ...[r.board.name, r.b.id, r.b.title, r.b.kind, r.b.note],
      ...fieldsOf(cols).map(([c]) => textOf(r.board, r.b, c)),
    ]),
  ]);
const cell = (s: string) =>
  s
    .replace(/[\\|]/g, '\\$&')
    .replace(/\s*\n\s*/g, '<br>')
    .trim();
export function listMarkdown(title: string, rows: Row[], cols: Columns) {
  const line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`,
    notes = rows.some((r) => r.b.note),
    head = [...cols.map((c) => c[1]), ...(notes ? ['Note'] : []), 'Board'];
  return (
    [
      `# ${title}`,
      '',
      line(head),
      line(head.map(() => '---')),
      ...rows.map((r) =>
        line([...cols.map(([c]) => textOf(r.board, r.b, c)), ...(notes ? [r.b.note] : []), r.board.name]),
      ),
    ].join('\n') + '\n'
  );
}
