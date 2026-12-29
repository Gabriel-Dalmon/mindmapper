// What every new block starts from.
import type { Block, Content } from './types.ts';

export const blank = (id: string, b: Partial<Block>): Block => ({
  id,
  title: '',
  kind: '',
  note: '',
  detail: '',
  fields: [],
  color: 'plain',
  parent: null,
  x: 0,
  y: 0,
  open: true,
  ...b,
});
/** An id no block of the board has. */
export const newId = (b: Pick<Content, 'blocks'>) => {
  let n = b.blocks.length + 1;
  while (b.blocks.some((x) => x.id === 'b' + n)) n++;
  return 'b' + n;
};
