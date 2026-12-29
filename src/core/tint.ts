// Colouring cards by what they say. Only the drawing changes: every block keeps its own colour.
import { low } from './words';
import { fieldColumns, textOf, type Column } from './cells';
import { COLORS } from './palette';
import { themed } from './theme';
import type { Block, Content } from './types';

/** After the theme's own five. */
const MORE = ['#ffb35c', '#6fd3cd', '#f2a0d0', '#b8c46a', '#a7b6d9'],
  SET = [...COLORS.filter((c) => c !== 'plain'), ...MORE];
export interface Tone {
  value: string;
  color: string;
  n: number;
}
/** What each colour means, in the order the values first appear. Values past the last colour share the plain one. */
export function tones(board: Content, by: Column): Tone[] {
  const seen = new Map<string, Tone>();
  for (const b of board.blocks) {
    const value = textOf(board, b, by).trim(),
      old = seen.get(low(value));
    if (!value) continue;
    if (old) old.n++;
    else seen.set(low(value), { value, color: SET[seen.size] ?? 'plain', n: 1 });
  }
  return [...seen.values()];
}
const copies = new WeakMap<Block, Block>();
/** The board as it is drawn. The same block gives the same copy, so only cards that changed are drawn again. */
export function tinted<T extends Content>(plain: T, by: Column | null): T {
  const board = themed(plain);
  const all = by && tones(board, by);
  if (!all || !all.length) return board;
  const color = new Map(all.map((t) => [low(t.value), t.color]));
  return {
    ...board,
    blocks: board.blocks.map((b) => {
      const c = color.get(low(textOf(board, b, by).trim())) ?? 'plain',
        old = copies.get(b);
      if (c === b.color) return b;
      if (old?.color === c) return old;
      const it = { ...b, color: c };
      copies.set(b, it);
      return it;
    }),
  };
}
/** What cards can be coloured by. */
export const tintsOf = (board: Content): [Column, string][] => [['kind', 'Kind'], ...fieldColumns(board.blocks)];
