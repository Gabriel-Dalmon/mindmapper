// What is taken over from the last layout must be what a fresh one gives.
import { clean, type Board, type Loose } from '@mindmapper/format';
import { edges, layout, prepare } from '@mindmapper/layout';
import { expect, test } from 'vitest';
import * as store from '../../src/core/store';

/** The same row of numbers every time. */
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const make = (next: () => number) => {
  const pick = (n: number) => Math.floor(next() * n);
  const blocks = Array.from({ length: 40 }, (_, i): Loose => ({
      id: 'b' + i,
      title: 'Block ' + i,
      kind: ['room', 'person'][i % 2],
      parent: i > 5 && i % 3 ? 'b' + pick(6) : null,
      x: pick(1500),
      y: pick(1500),
      graph: i === 2,
      fields: i % 4 ? [{ name: 'size', value: String(i) }] : [],
      ...(i === 7 && { fields: [{ name: 'size', value: '=sum' }] }),
      ...(i === 9 && { list: { kind: 'room', show: 'size' } }),
      ...(i === 11 && { shape: '0,0 1000,0 1000,1000 0,1000', w: 300, h: 200 }),
    })),
    links = Array.from({ length: 40 }, (_, i): Loose => ({
      from: 'b' + pick(40),
      to: i % 10 ? 'b' + pick(40) : '',
      ...(i % 10 ? {} : { end: { x: pick(900), y: pick(900) } }),
      dir: ['->', '--', '<->'][i % 3],
      label: i % 2 ? 'link ' + i : '',
    }));
  return prepare<Board>({ ...clean({ name: 'Any', blocks, links }), id: 'any', updated: 1 });
};
test.each([3, 77, 1234])('edits one after the other, seed %i', (seed) => {
  const next = dice(seed),
    pick = (n: number) => Math.floor(next() * n);
  store.create(make(next), 'any');
  for (const root of [null, 'b2']) {
    let map = layout(store.S.board, root),
      lines = edges(store.S.board, map, root),
      kept = 0;
    for (let i = 0; i < 40; i++) {
      store.change((b) => {
        const it = b.blocks[pick(40)],
          to = b.blocks[pick(6)];
        if (i % 5 === 0) it.title += ' and more words';
        else if (i % 5 === 1) it.open = !it.open;
        else if (i % 5 === 2 && !it.graph && b.blocks.indexOf(it) > 5) it.parent = pick(2) ? to.id : null;
        else if (i % 5 === 3) b.links[pick(40)].label = 'other ' + i;
        else Object.assign(it, { x: pick(1500), y: pick(1500) });
      });
      const was = map,
        { board } = store.S;
      map = layout(board, root, was);
      lines = edges(board, map, root, undefined, lines);
      expect(map).toEqual(layout(board, root));
      expect([...map.keys()]).toEqual([...layout(board, root).keys()]);
      expect(lines).toEqual(edges(board, map, root));
      for (const [id, r] of map) kept += +(was.get(id) === r);
    }
    expect(kept).toBeGreaterThan(root ? 0 : 600);
  }
});
