import { describe, expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { toJSON } from '../../src/core/json';
import { layout } from '../../src/core/layout';
import { must } from '../../src/core/tree';
import {
  align,
  arrowsWith,
  caughtBy,
  copyAll,
  dropAll,
  groupAll,
  partOf,
  placeAll,
  removeAll,
  spaceOut,
  tidySome,
  topsOf,
} from '../../src/core/several';
import { compare } from '../../src/core/merge';
import { carry, howFor } from '../../src/core/move';
import { fitIn } from '../../src/core/spacing';
import { snap } from '../../src/core/snap';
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
  test('line up by an edge or a middle, without lying over each other', () => {
    const b = make([at('a', 0, 0), at('b', 200, 10), at('c', 90, 200, { w: 300 })]);
    align(b, layout(b), ['a', 'b', 'c'], 'left');
    expect(['a', 'b', 'c'].map((id) => place(b, id)[0])).toEqual([0, 0, 0]);
    const rs = layout(b);
    expect(overlaps(rs.get('a')!, rs.get('b')!)).toBe(false);
    align(b, rs, ['a', 'c'], 'right');
    expect(place(b, 'a')[0]).toBe(300 - rs.get('a')!.w);
    const c = make([at('a', 0, 0), at('b', 200, 80), at('c', 400, 30)]);
    align(c, layout(c), ['a', 'b', 'c'], 'middle');
    expect(new Set(['a', 'b', 'c'].map((id) => place(c, id)[1])).size).toBe(1);
    expect(['a', 'b', 'c'].map((id) => place(c, id)[0])).toEqual([0, 200, 400]);
  });
  test('are spaced out evenly between the outer two', () => {
    const b = make([at('a', 0, 0), at('b', 180, 0), at('c', 800, 0)]);
    spaceOut(b, layout(b), ['a', 'b', 'c'], 'x');
    expect(['a', 'b', 'c'].map((id) => place(b, id)[0])).toEqual([0, 400, 800]);
  });
  test('are lined up only with those in the same place', () => {
    const b = town();
    align(b, layout(b), ['a', 'c', 'in'], 'right');
    expect(must(b, 'in')).toMatchObject({ x: 0, y: 0, parent: 'box' });
  });
  test('go to the nearest free place together, and push nothing away', () => {
    const b = make([at('p', 0, 0), at('q', 400, 200), at('stays', 0, 80)]),
      ids = ['p', 'q'];
    align(b, layout(b), ids, 'left');
    const by = gap(b, 'p', 'q');
    fitIn(b, ids);
    expect(place(b, 'stays')).toEqual([0, 80]);
    expect(gap(b, 'p', 'q')).toEqual(by);
    const map = layout(b);
    for (const id of ids) expect(overlaps(map.get(id)!, map.get('stays')!)).toBe(false);
  });
  test('are tidied where they stand, and the rest stays', () => {
    const b = town(),
      others = place(b, 'g');
    tidySome(b, layout(b), ['a', 'b']);
    expect(Math.min(place(b, 'a')[0], place(b, 'b')[0])).toBe(0);
    expect(Math.min(place(b, 'a')[1], place(b, 'b')[1])).toBe(0);
    expect(place(b, 'g')).toEqual(others);
  });
  test('go to another board as they stand, with links and arrows among them', () => {
    const b = town(),
      to: Board = { ...make([at('z', 0, 0)]), id: 'other' },
      { here, to: there, ids, lost } = carry(b, ['a', 'b'], to, howFor(b, ['a', 'b'], false, false));
    expect(gap(there, ids.get('a')!, ids.get('b')!)).toEqual(gap(b, 'a', 'b'));
    expect(there.links.map((l) => l.label).sort()).toEqual(['loose', 'road']);
    const loose = there.links.find((l) => l.label === 'loose')!;
    expect(loose.start!.x - place(there, ids.get('a')!)[0]).toBe(40);
    expect(here.links).toEqual([]);
    expect(lost).toBe(1);
    const stay = carry(b, ['a', 'b'], to, howFor(b, ['a', 'b'], false, true));
    expect(must(stay.here, 'a').refs).toMatchObject([{ board: 'other', block: stay.ids.get('a') }]);
    expect(stay.here.links.map((l) => l.label)).toEqual(['river']);
  });
});
describe('Snapping', () => {
  const box = (x: number, y: number): Box => ({ x, y, w: 100, h: 40 });
  test('goes to the nearest edge or middle within reach, and shows the line', () => {
    expect(snap(box(4, 200), [box(0, 0)], 8)).toEqual({ dx: -4, dy: 0, guides: expect.any(Array) });
    expect(snap(box(4, 200), [box(0, 0)], 8).guides).toContainEqual({ x: 0, y: 0, w: 0, h: 240 });
    expect(snap(box(150, 44), [box(0, 0)], 8)).toMatchObject({ dx: 0, dy: -4 });
  });
  test('leaves alone what is not near anything', () => {
    expect(snap(box(130, 100), [box(0, 0)], 8)).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});
