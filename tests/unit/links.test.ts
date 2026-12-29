import { describe, expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { part } from '../../src/core/part';
import { toJSON } from '../../src/core/json';
import { toLinksCSV } from '../../src/core/csv';
import { toMermaid } from '../../src/core/mermaid';
import { edges, extent } from '../../src/core/edges';
import { layout } from '../../src/core/layout';
import { bendLike, bendsAt, bendsFrom, copied, dotsOf, turned } from '../../src/core/links';
import { apply, compare } from '../../src/core/merge';
import { carry } from '../../src/core/move';
import * as store from '../../src/core/store';
import type { Board, Dot, Link, Loose } from '../../src/core/types';

const at = (id: string, x: number, more: Loose = {}) => ({ id, title: id.toUpperCase(), x, y: 0, ...more });
const make = (links: Loose[], id = 'map'): Board => ({
  ...store.prepare(
    clean({
      name: 'Map',
      blocks: [at('a', 0), at('b', 400), at('g', 800, { graph: true }), at('k', 0, { parent: 'g' })],
      links,
    }),
  ),
  id,
  updated: 1,
});
const ROAD = { from: 'a', to: 'b', dir: '--', label: 'road', color: 'coral', width: 18, line: 'dashed' },
  RIVER = { start: { x: 0, y: 300 }, end: { x: 500, y: 320 }, dir: '--', label: '', color: 'blue', via: [[500, 200]] },
  HINT = { from: 'a', end: { x: 50, y: 200 }, dir: '->', label: 'look here' },
  DEEP = { start: { x: 5, y: 5 }, end: { x: 90, y: 5 }, dir: '->', label: '', on: 'g' },
  ALL = [ROAD, RIVER, HINT, DEEP];
const said = (b: { links: Link[] }) => b.links.map(({ id: _, ...l }) => l);

describe('What a link may be', () => {
  test('the usual look is kept when it is said, because a theme may say otherwise', () => {
    expect(make([{ from: 'a', to: 'b', dir: '->', label: 'x', color: 'plain', width: 3 }]).links).toEqual([
      { id: 'l1', from: 'a', to: 'b', dir: '->', label: 'x', color: 'plain', width: 3 },
    ]);
  });
  test('is repaired instead of trusted', () => {
    const b = make([
      { from: 'a' },
      { from: 'gone', to: 'b' },
      { from: 'gone', to: 'b', start: { x: 1, y: 1 } },
      { start: { x: 1, y: 1 }, end: { x: 'z', y: 1 } },
      { ...DEEP, on: 'a' },
      { from: 'a', to: 'b', color: 'url(x)', width: -4, line: 'wavy', via: [[1], ['a', 2], null], angled: true },
      { from: 'a', to: 'b', width: 1e9, start: { x: 1, y: 1 }, on: 'g' },
    ]);
    expect(said(b)).toEqual([
      { from: 'a', to: 'b', dir: '->', label: '' },
      { from: 'a', to: 'b', dir: '->', label: '', width: 60 },
    ]);
  });
  test('comes back from storage, Markdown and JSON', () => {
    const b = make(ALL);
    expect(b.links).toHaveLength(4);
    expect(clean(JSON.parse(JSON.stringify(b))).links).toEqual(b.links);
    expect(parse(toMarkdown(b, { layout: true })).links).toEqual(b.links);
    expect(parse(toJSON(b)).links).toEqual(b.links);
  });
  test('is only a drawing when tied to nothing, so plain exports leave that out', () => {
    const b = make(ALL);
    expect(toMarkdown(b)).toContain('- a -- b: road');
    expect(toMarkdown(b)).not.toMatch(/@|look here|~/);
    expect(JSON.parse(toJSON(b, { layout: false })).links).toHaveLength(1);
    expect(toLinksCSV(b).trim().split('\n')).toHaveLength(2);
    expect(toMermaid(b)).not.toContain('undefined');
    expect(toMermaid({ ...b, structure: 'states' })).not.toContain('undefined');
    expect(part(b, 'g').links).toHaveLength(1);
    expect(part(b, 'a').outside).toHaveLength(1);
  });
});

describe('Drawing it', () => {
  test('loose ends show on their own canvas only', () => {
    const b = make(ALL),
      on = (root: string | null) => edges(b, layout(b, root), root).map((e) => e.link.id);
    expect(on(null)).toEqual(['l1', 'l2', 'l3']);
    expect(on('g')).toEqual(['l4']);
    const [, river] = edges(b, layout(b), null);
    expect(river.dots.map((d) => [d.x, d.y])).toEqual([
      [0, 300],
      [246, 410],
      [500, 320],
    ]);
    expect(river.d).toContain('C');
    const angled = { ...b, links: [{ ...b.links[1], angled: true as const }] };
    expect(edges(angled, layout(b), null)[0].d).not.toContain('C');
    const all = extent(b, layout(b))!;
    expect(all.y + all.h).toBeGreaterThan(400);
  });
  test('an arrow head stops short of its block, a plain end touches it', () => {
    const at = (dir: Link['dir'], x: number, y: number, width = 2) => {
      const b = make([{ id: 'l', from: 'a', to: 'k', label: '', dir, width }]);
      Object.assign(
        b.blocks.find((k) => k.id === 'k')!,
        { parent: null, x, y },
      );
      const map = layout(b),
        { dots } = edges(b, map)[0];
      return ['a', 'k'].map((id, i) => {
        const r = map.get(id)!,
          d = dots[i];
        return Math.round(Math.hypot(Math.max(r.x - d.x, 0, d.x - r.x - r.w), Math.max(r.y - d.y, 0, d.y - r.y - r.h)));
      });
    };
    // straight on, and at a slant
    for (const [x, y] of [
      [600, 0],
      [0, 500],
      [500, 300],
    ]) {
      expect(at('--', x, y)).toEqual([0, 0]);
      expect(at('->', x, y)).toEqual([0, 7]);
      expect(at('<->', x, y)).toEqual([7, 7]);
      expect(at('->', x, y, 10)).toEqual([0, 11]);
    }
    const [, close] = at('->', 180, 0, 10); // hardly any room between them
    expect(close).toBeLessThan(6);
  });
  test('bends follow the ends, and turn round with them', () => {
    const frame: [[number, number], [number, number]] = [
      [10, 20],
      [310, 420],
    ];
    const back = bendsAt(frame, bendsFrom(frame, [[100, 300]]))[0];
    expect(Math.hypot(back[0] - 100, back[1] - 300)).toBeLessThan(1);
    const b = make([
        {
          ...ROAD,
          via: [
            [200, 300],
            [600, -100],
          ],
        },
      ]),
      way = (l: Link) => edges({ ...b, links: [l] }, layout(b))[0].dots.map((d) => [Math.round(d.x), Math.round(d.y)]);
    expect(way(turned(b.links[0]))).toEqual(way(b.links[0]).reverse());
  });
  test('a line shaped by hand keeps its curves and corners, also turned round and in text', () => {
    const b = make([ROAD]),
      map = layout(b),
      e = edges(b, map)[0],
      [p, q] = [e.dots[0], e.dots[1]],
      bent = { x: p.x + 40, y: p.y + 150, in: [-30, -10], out: [60, 20], soft: true } as Dot,
      corner = { x: q.x, y: q.y + 200 };
    bendLike(b.links[0], e.frame, [p, bent, corner, q]);
    const [l] = b.links;
    expect(l.via!.map((v) => v.length)).toEqual([6, 6]);
    expect(l.via![1].slice(2)).toEqual([0, 0, 0, 0]);
    const drawn = (x: Link) => edges({ ...b, links: [x] }, map)[0],
      near = (d: Dot) => [d.x, d.y, ...(d.in ?? []), ...(d.out ?? [])].map((n) => Math.round(n / 3));
    const [, one, two] = drawn(l).dots;
    expect([near(one), near(two)]).toEqual([near(bent), near(corner)]);
    expect([one.soft, two.soft]).toEqual([true, undefined]);
    const back = drawn(turned(l)).dots[2];
    expect(near({ ...back, in: back.out, out: back.in })).toEqual(near(one));
    expect(parse(toMarkdown(b, { layout: true })).links[0].via).toEqual(l.via);
    expect(parse(toJSON(b)).links[0].via).toEqual(l.via);
    // a usual curve needs no more than its place
    bendLike(l, e.frame, dotsOf({ via: [[500, 200]] }, e.frame, [p.x, p.y], [q.x, q.y]));
    expect(l.via).toEqual([[500, 200]]);
    bendLike(l, e.frame, [p, corner, q]);
    expect(l).toMatchObject({ angled: true });
  });
});

describe('Elsewhere', () => {
  test('copies follow the copies of their blocks', () => {
    const ids = new Map([
        ['a', 'x'],
        ['g', 'y'],
      ]),
      [road, river, hint, deep] = make(ALL).links;
    expect(copied(road, ids)).toBeNull();
    expect(copied(river, ids)).toBeNull();
    expect(copied(river, ids, 'top')).toMatchObject({ on: 'top', from: '', to: '' });
    expect(copied(hint, ids)).toMatchObject({ from: 'x', to: '', end: HINT.end });
    expect(copied(deep, ids)).toMatchObject({ on: 'y' });
  });
  test('moving a block takes the arrows on it along', () => {
    const b = make(ALL),
      to: Board = { ...make([], 'other'), blocks: [] };
    const a = carry(b, ['a'], to, { stay: false, contents: false });
    expect(a.to.links).toMatchObject([{ from: a.ids.get('a'), label: 'look here' }]);
    expect(a.here.links.map((l) => l.label)).toEqual(['', '']);
    const g = carry(b, ['g'], to, { stay: true, contents: true });
    expect(g.to.links).toMatchObject([{ from: '', to: '', start: DEEP.start }]);
    expect(g.to.links[0]).not.toHaveProperty('on');
  });
  test('an import that says nothing of looks or loose arrows leaves them alone', () => {
    const b = make(ALL);
    expect(compare(b, parse(toMarkdown(b))).items).toEqual([]);
    expect(compare(b, parse(toMarkdown(b, { layout: true }))).items).toEqual([]);
    const text = toMarkdown(b, { layout: true })
        .replace('~ coral 18 dashed', '~ blue 7')
        .replace('- @0,300 -- @500,320', '- @0,310 -- @500,320'),
      plan = compare(b, parse(text));
    expect(plan.items.map((i) => [i.group, i.sub])).toEqual([
      ['changed', 'look of the link'],
      ['added', 'link'],
      ['removed', 'link'],
    ]);
    for (const i of plan.items) i.on = true;
    apply(b, plan);
    expect(b.links[0]).toMatchObject({ id: 'l1', color: 'blue', width: 7 });
    expect(b.links.filter((l) => !l.from && !l.to)).toHaveLength(2);
  });
});
