import { expect, test } from 'vitest';
import { sideBySide } from '../../src/core/compare';
import { clean } from '../../src/core/formats';
import { readPlan, savePlan } from '../../src/core/present';
import type { Board } from '../../src/core/types';

const board: Board = {
  ...clean({
    blocks: [
      { id: 'a', title: 'A', kind: 'flat', note: 'Sunny', fields: [{ name: 'Rent', value: '900' }] },
      {
        id: 'b',
        title: 'B',
        kind: 'Flat',
        fields: [
          { name: 'rent', value: '800' },
          { name: 'floor', value: '3' },
        ],
      },
      { id: 'c', title: 'C', parent: 'a' },
    ],
  }),
  id: 'x',
  updated: 1,
};
test('blocks are compared row by row, whatever the capitals', () => {
  expect(sideBySide(board, board.blocks.slice(0, 2))).toEqual([
    { name: 'Kind', values: ['flat', 'Flat'], differs: false },
    { name: 'Rent', values: ['900', '800'], differs: true },
    { name: 'floor', values: ['', '3'], differs: true },
    { name: 'Note', values: ['Sunny', ''], differs: true },
    { name: 'Inside', values: ['C', ''], differs: true },
  ]);
});
test('a presentation starts in outline order and keeps what was chosen', () => {
  expect(readPlan(board)).toEqual({ order: ['a', 'c', 'b'], off: [] });
  savePlan('x', { order: ['b', 'gone', 'a'], off: ['a', 'gone'] });
  expect(readPlan(board)).toEqual({ order: ['b', 'a', 'c'], off: ['a'] });
});
