// Every block of a project as one list, whichever board it is on.
import { fieldColumns, low, matches, setValue, sortRows, valueOf, type Column, type Sort } from './cells';
import { csv } from './formats';
import { bringPatterns, followKind, patternOf } from './kinds';
import { find, reflow } from './layout';
import { boardsIn, patterns } from './projects';
import { edit } from './store';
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
  return sort ? sortRows(list, sort.dir, (r) => valueOf(r.board, r.b, sort.col)) : list;
}
/** With one kind chosen, what that kind starts with is there to fill in even where no block has it yet. */
export function listColumns(p: Project, rows: Row[], kind: string | null, typing: Column | null = null) {
  const known: Pick<Content, 'kinds'> = { kinds: p.kinds };
  for (const board of new Set(rows.map((r) => r.board))) bringPatterns(known, board);
  const first = kind ? (patternOf(known, kind)?.fields ?? []) : [],
    last = typing?.startsWith('f:') ? [typing.slice(2)] : [];
  const fields = fieldColumns(
      rows.map((r) => r.b),
      first,
      last,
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
}
/** Changes one value, on whichever board. Null when nothing changed, false when it could not be saved. */
export function setCell(board: string, block: string, col: Column, text: string): Step | null | false {
  const v = text.replace(/\s+/g, ' ').trim();
  let old: Block | undefined;
  if (!edit(board, (b) => (old = find(b, block)), true) || !old) return false;
  const was = partsOf(old),
    next = structuredClone(old);
  if (v === valueOf({ links: [] }, old, col)) return null;
  setValue(next, col, v);
  if (col === 'kind') edit(board, (b) => followKind(patterns(b), next), true);
  const step = { board, block, was, now: partsOf(next) };
  if (same(was, step.now)) return null;
  return put(step, step.now) && step;
}
/** False when the block was changed since, or is gone. */
export function unsetCell(step: Step) {
  let is: Block | undefined;
  edit(step.board, (b) => (is = find(b, step.block)), true);
  return !!is && same(partsOf(is), step.now) && put(step, step.was);
}
const put = ({ board, block }: Step, parts: Parts) =>
  edit(board, (b) => {
    Object.assign(find(b, block)!, structuredClone(parts));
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
      ...fieldsOf(cols).map(([c]) => valueOf(r.board, r.b, c)),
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
        line([...cols.map(([c]) => valueOf(r.board, r.b, c)), ...(notes ? [r.b.note] : []), r.board.name]),
      ),
    ].join('\n') + '\n'
  );
}
