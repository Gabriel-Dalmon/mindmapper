// One value of a block at a time, as the table and a project's list of blocks show and edit it.
import type { Block, Content } from './types';

/** 'title', 'kind', 'links' or 'f:<field name>'. */
export type Column = string;
export interface Sort {
  col: Column;
  dir: 1 | -1;
}
export const low = (s: unknown) => String(s ?? '').toLowerCase();
export const fieldOf = (b: Block, name: string) => b.fields.find((f) => low(f.name) === low(name));
export function valueOf(board: Pick<Content, 'links'>, b: Block, col: Column): string {
  if (col === 'title') return b.title;
  if (col === 'kind') return b.kind;
  if (col === 'links') return String(board.links.filter((l) => l.from === b.id || l.to === b.id).length);
  return fieldOf(b, col.slice(2))?.value || '';
}
/** Call it inside an edit. A field the block does not have is added once there is something to put in it. */
export function setValue(b: Block, col: Column, v: string) {
  if (col === 'title') b.title = v;
  else if (col === 'kind') b.kind = v.replace(/[()]/g, '');
  else {
    const name = col.slice(2),
      f = fieldOf(b, name);
    if (f) f.value = v;
    else if (v) b.fields.push({ name, value: v });
  }
}
export function matches(b: Block, query: string) {
  const s = low(query.trim());
  return (
    !s || low([b.title, b.kind, b.note, b.detail, ...b.fields.flatMap((f) => [f.name, f.value])].join('\n')).includes(s)
  );
}
/** Sorts in place; what has no value comes last either way. */
export function sortRows<T>(rows: T[], dir: 1 | -1, value: (row: T) => string) {
  const n = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }),
    v = new Map(rows.map((r) => [r, value(r)]));
  return rows.sort((a, b) => +!v.get(a) - +!v.get(b) || dir * n.compare(v.get(a)!, v.get(b)!));
}
/** The fields of these blocks, those most of them have first. `first` come before all others. */
export function fieldColumns(blocks: Iterable<Block>, first: string[] = [], last: string[] = []) {
  const seen = new Map<string, { name: string; n: number }>();
  const add = (name: string, n: number) => {
    const c = seen.get(low(name));
    if (c) c.n += n;
    else seen.set(low(name), { name, n });
  };
  for (const name of first) add(name, Infinity);
  for (const b of blocks) for (const f of b.fields) add(f.name, 1);
  for (const name of last) add(name, 0);
  return [...seen.values()]
    .sort((a, b) => (a.n === b.n ? 0 : b.n - a.n))
    .map((c): [col: Column, name: string] => ['f:' + c.name, c.name]);
}
