import { describe, expect, test } from 'vitest';
import { clean, parse, toJSON, toMarkdown } from '../../src/core/formats';
import { layout, must } from '../../src/core/layout';
import {
  arrowsWith,
  caughtBy,
  copyAll,
  dropAll,
  groupAll,
  partOf,
  placeAll,
  removeAll,
  topsOf,
} from '../../src/core/several';
import { compare } from '../../src/core/merge';
import * as store from '../../src/core/store';
import type { Block, Board, Box, Loose } from '../../src/core/types';

const at = (id: string, x: number, y: number, more: Loose = {}) => ({ id, title: id.toUpperCase(), x, y, ...more });
const make = (blocks: Loose[], links: Loose[] = []): Board => ({
  ...store.prepare(clean({ name: 'Map', blocks, links })),
  id: 'map',
  updated: 1,
});
const town = () =>
  make(
    [
      at('a', 0, 0),
      at('b', 200, 60),
      at('c', 0, 600),
      at('box', 500, 0),
      at('in', 0, 0, { parent: 'box' }),
      at('g', 500, 600, { graph: true }),
      at('deep', 0, 0, { parent: 'g' }),
    ],
    [
      { from: 'a', to: 'b', dir: '->', label: 'road' },
      { from: 'b', to: 'c', dir: '--', label: 'river' },
      { start: { x: 40, y: 50 }, end: { x: 190, y: 55 }, dir: '->', label: 'loose' },
    ],
  );
const place = (b: Board, id: string) => {
  const r = layout(b).get(id)!;
  return [r.x, r.y];
};
const gap = (b: Board, p: string, q: string) => {
  const [x, y] = place(b, p),
    [u, v] = place(b, q);
  return [u - x, v - y];
};

const overlaps = (p: Box, q: Box) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

describe('Several blocks', () => {
  test('one inside another that is chosen too does not count twice', () => {
    expect(topsOf(town(), ['in', 'box', 'a'])).toEqual(['a', 'box']);
    expect(topsOf(town(), ['in', 'a'])).toEqual(['a', 'in']);
  });
  test('a drawn box takes cards it touches, and boxes only when they are all in it', () => {
    const b = town(),
      map = layout(b),
      box = map.get('box')!;
    expect(caughtBy(map, { x: -10, y: -10, w: 220, h: 90 }).sort()).toEqual(['a', 'b']);
    expect(caughtBy(map, { x: box.x + 5, y: box.y + 5, w: box.w, h: box.h })).toEqual(['in']);
    expect(caughtBy(map, { x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 }).sort()).toEqual(['box', 'in']);
  });
  test('they move as one, take the arrow among them along and push others away', () => {
    const b = town(),
      was = gap(b, 'a', 'b'),
      map = layout(b);
    expect([...arrowsWith(b, map, null, ['a', 'b'])]).toEqual(['l3']);
    dropAll(b, map, null, ['a', 'b'], { dx: 0, dy: 590, into: null, stay: true });
    expect(gap(b, 'a', 'b')).toEqual(was);
    expect(place(b, 'a')).toEqual([0, 590]);
    expect(b.links[2].start).toEqual({ x: 40, y: 640 });
    const now = layout(b);
    for (const id of ['a', 'b']) expect(overlaps(now.get(id)!, now.get('c')!)).toBe(false);
  });
  test('dropped in a box they keep their places to each other', () => {
    const b = town(),
      was = gap(b, 'a', 'b');
    dropAll(b, layout(b), null, ['a', 'b'], { dx: 520, dy: 120, into: 'box', stay: false });
    expect([must(b, 'a').parent, must(b, 'b').parent]).toEqual(['box', 'box']);
    expect(gap(b, 'a', 'b')).toEqual(was);
  });
  test('dropped in a closed subgraph they go to a free place in it', () => {
    const b = town();
    dropAll(b, layout(b), null, ['a', 'b'], { dx: 500, dy: 600, into: 'g', stay: false });
    const inside = layout(b, 'g');
    expect([...inside.keys()].sort()).toEqual(['a', 'b', 'deep']);
    const rs = [...inside.values()];
    for (const p of rs) for (const q of rs) if (p !== q) expect(overlaps(p, q)).toBe(false);
  });
  test('copies stand beside the first ones with the links among them', () => {
    const b = town(),
      fresh = copyAll(b, layout(b), null, ['a', 'b']);
    expect(fresh).toHaveLength(2);
    expect(gap(b, fresh[0], fresh[1])).toEqual(gap(b, 'a', 'b'));
    expect(place(b, 'a')).toEqual([0, 0]);
    expect(b.links.filter((l) => l.from === fresh[0] && l.to === fresh[1])).toHaveLength(1);
    expect(b.links.filter((l) => l.label === 'loose')).toHaveLength(2);
    expect(new Set(b.links.map((l) => l.id)).size).toBe(b.links.length);
  });
  test('taken away with their links and what is inside', () => {
    const b = town();
    removeAll(b, layout(b), null, ['b', 'box']);
    expect(b.blocks.map((x) => x.id)).toEqual(['a', 'c', 'g', 'deep']);
    expect(b.links.map((l) => l.label)).toEqual(['loose']);
  });
  test('put elsewhere or grouped in a new block', () => {
    const b = town(),
      was = gap(b, 'a', 'b');
    placeAll(b, layout(b), null, ['a', 'b'], 'box');
    expect(gap(b, 'a', 'b')).toEqual(was);
    const c = town(),
      stood = place(c, 'a'),
      box = { ...structuredClone(must(c, 'a')), id: 'new', title: '', parent: null } as Block;
    groupAll(c, layout(c), ['a', 'b'], box);
    expect([must(c, 'a').parent, must(c, 'b').parent]).toEqual(['new', 'new']);
    expect(gap(c, 'a', 'b')).toEqual(was);
    expect(place(c, 'a')).toEqual(stood);
  });
  test('exported they are a part of the board that can be read back', () => {
    const b = town(),
      p = partOf(b, layout(b), null, ['b', 'box']);
    expect(p.blocks.map((x) => x.id)).toEqual(['b', 'box', 'in']);
    expect(p.outside!.map((l) => l.title).sort()).toEqual(['A', 'C']);
    expect(b).toEqual(town());
    expect(toMarkdown(p)).toContain('Part of: Map');
    expect(parse(toJSON(p)).blocks.map((x) => x.title)).toEqual(['B', 'BOX', 'IN']);
  });
  test('an exported choice is merged back in place', () => {
    const b = town(),
      text = toMarkdown(partOf(b, layout(b), null, ['a', 'box', 'deep']), { layout: true });
    expect(compare(b, parse(text)).items).toEqual([]);
    const [one] = compare(b, parse(text.replace('IN', 'INN'))).items;
    expect(one).toMatchObject({ group: 'changed', id: 'in' });
    // what is missing inside any of them is noticed, the rest of the board is not
    const less = compare(
      b,
      parse(
        text
          .split('\n')
          .filter((l) => !/\bIN\b/.test(l))
          .join('\n'),
      ),
    ).items;
    expect(less.map((i) => [i.group, 'id' in i && i.id])).toEqual([['removed', 'in']]);
  });
});
