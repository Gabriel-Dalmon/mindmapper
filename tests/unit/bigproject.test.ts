import { clean } from '@mindmapper/format';
import { layout } from '@mindmapper/layout';
import { expect, test } from 'vitest';
import { atlas } from '../../src/core/projects';

// Laying it all out again for every block once froze the map of a project like this one.
test('the map of a large project whose boards have no place yet is made at once', () => {
  const all = Array.from({ length: 40 }, (_, n) => ({
      ...clean({
        name: 'Board ' + n,
        blocks: Array.from({ length: 60 }, (_, i) => ({
          id: 'b' + (i + 1),
          title: 'Block ' + i,
          x: (i % 6) * 200,
          y: Math.floor(i / 6) * 140,
        })),
      }),
      id: 'x' + n,
      updated: n,
    })),
    from = performance.now(),
    map = atlas({ id: 's', name: 'S', updated: 1, boards: all.map(({ id }) => ({ id })) }, all);
  expect(performance.now() - from).toBeLessThan(4500);
  const rects = layout(map),
    cards = all.map(({ id }) => rects.get(id)!);
  for (const [i, a] of cards.entries())
    for (const b of cards.slice(i + 1))
      expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
});
