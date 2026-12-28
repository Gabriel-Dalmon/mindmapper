// A few blocks side by side, with what they say about the same thing in one row.
import { fieldColumns, textOf } from './cells';
import { kidsOf } from './layout';
import type { Block, Content } from './types';

export interface CompareRow {
  name: string;
  values: string[];
  /** Not all of them say the same. */
  differs: boolean;
}
export function sideBySide(board: Content, blocks: Block[]): CompareRow[] {
  const row = (name: string, value: (b: Block) => string): CompareRow => {
    const values = blocks.map(value);
    return { name, values, differs: new Set(values.map((v) => v.trim().toLowerCase())).size > 1 };
  };
  return [
    row('Kind', (b) => b.kind),
    ...fieldColumns(blocks).map(([col, name]) => row(name, (b) => textOf(board, b, col))),
    row('Note', (b) => b.note),
    row('Inside', (b) =>
      kidsOf(board, b.id)
        .map((k) => k.title || 'Untitled')
        .join(', '),
    ),
  ].filter((r) => r.values.some(Boolean));
}
