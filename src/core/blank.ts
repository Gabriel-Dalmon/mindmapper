// What every new block starts from.
import type { Block } from './types';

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
