import { describe, expect, test } from 'vitest';
import {
  clean,
  parse,
  toMarkdown,
  toJSON,
  bend,
  cleanShape,
  contains,
  framed,
  middleOf,
  must,
  oval,
  sharpen,
  soften,
  split,
  type Board,
  type Dot,
  type Loose,
} from '@mindmapper/format';
import { areaOf, arrange, dropAll, freeSpot, reflow, edges, layout } from '@mindmapper/layout';

const L: Dot[] = [
  [0, 0],
  [1000, 0],
  [1000, 400],
  [400, 400],
  [400, 1000],
  [0, 1000],
].map(([x, y]) => ({ x, y }));
const SQUARE: Dot[] = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 1000, y: 1000 },
  { x: 0, y: 1000 },
];
const board = (blocks: Loose[], more: Loose = {}): Board => ({ ...clean({ blocks, ...more }), id: 'x', updated: 1 });
const lake = (o: Loose = {}) => ({ id: 'l', title: 'Lake', x: 100, y: 100, w: 400, h: 400, shape: L, ...o });

describe('Editing dots', () => {
  const square: Dot[] = [
    { x: 0, y: 0 },
    { x: 90, y: 0 },
    { x: 90, y: 90 },
    { x: 0, y: 90 },
  ];
  test('bending brings the middle of a side to the finger', () => {
    const m = middleOf(bend(square, 0, { x: 45, y: -30 }), 0);
    expect([m.x, m.y]).toEqual([expect.closeTo(45), expect.closeTo(-30)]);
  });
  test('a round dot stays round when a side next to it is bent', () => {
    const [, d] = bend(soften(square, 1), 0, { x: 40, y: -30 });
    expect(d.in![0] * d.out![1] - d.in![1] * d.out![0]).toBeCloseTo(0);
    expect(d.in![0] * d.out![0] + d.in![1] * d.out![1]).toBeLessThan(0);
  });
  test('a new dot does not change the line, and a sharp one has no pulls', () => {
    const o = oval(),
      more = split(o, 0);
    expect(more).toHaveLength(5);
    expect(framed(more).box.w).toBeCloseTo(framed(o).box.w, 0);
    expect(sharpen(o, 0)[0]).toEqual({ x: 500, y: 0 });
  });
  test('what is no shape is left out', () => {
    expect([cleanShape('0,0 1,1'), cleanShape([{ x: 1 }, 2, 3]), cleanShape(null), cleanShape('a b c')]).toEqual(
      Array(4).fill(undefined),
    );
    expect(clean({ blocks: [{ id: 'a', shape: 'junk', area: { x: 1, y: 1, w: 5 } }] }).blocks[0]).not.toHaveProperty(
      'area',
    );
  });
});
describe('On the map', () => {
  const inside = (b: Board, id: string, of = 'l') => {
    const m = layout(b),
      r = m.get(id)!,
      s = m.get(of)!;
    return [
      [0, 0],
      [r.w, 0],
      [0, r.h],
      [r.w, r.h],
    ].every(([x, y]) => contains(s.poly!, r.x + x - s.x, r.y + y - s.y));
  };
  test('a shape has its own size, and its text stands inside it', () => {
    const r = layout(board([lake()])).get('l')!;
    expect([r.x, r.y, r.w, r.h]).toEqual([100, 100, 400, 400]);
    expect(contains(r.poly!, r.face!.x + r.face!.w / 2, r.face!.y + r.face!.h / 2)).toBe(true);
  });
  test('it is drawn larger for what it holds, and at its own size again without it', () => {
    const b = board([lake({ w: 100, h: 100 }), { id: 'k', title: 'Boat', parent: 'l', x: 200, y: 200 }]),
      was = JSON.stringify(b);
    expect(layout(b).get('l')!.w).toBeGreaterThan(200);
    expect(inside(b, 'k')).toBe(true);
    expect(JSON.stringify(b)).toBe(was);
    b.blocks[0].open = false;
    const shut = layout(b).get('l')!;
    b.blocks = [{ ...b.blocks[0], open: true }];
    expect(layout(b).get('l')!.w).toBeLessThanOrEqual(shut.w);
  });
  test('what is inside keeps its place while the shape around it grows', () => {
    const b = board([lake(), { id: 'k', title: 'Boat', parent: 'l', x: 20, y: 200 }]),
      at = () => (({ x, y }) => [x, y])(layout(b).get('k')!);
    expect(at()).toEqual([120, 300]);
    b.blocks.push({ ...b.blocks[1], id: 'n', x: 600, y: 700 });
    expect(at()).toEqual([120, 300]);
    expect(inside(b, 'k') && inside(b, 'n')).toBe(true);
  });
  describe('moving what is inside', () => {
    const seen = (b: Board, id: string) => (({ x, y, w, h }) => ({ x, y, w, h }))(layout(b).get(id)!),
      drop = (b: Board, id: string, dx: number, dy: number, into: string | null = 'l') =>
        dropAll(b, layout(b), null, [id], { dx, dy, into, stay: must(b, id).parent === into }),
      kid = (id: string, x: number, y: number, o: Loose = {}) => ({ id, title: id, parent: 'l', x, y, w: 100, ...o });
    test('to its edge or onto another neither moves nor resizes the shape', () => {
      for (const shape of [L, oval()]) {
        const b = board([lake({ shape, w: 500, h: 500 }), kid('k', 60, 220), kid('n', 320, 100)]),
          was = seen(b, 'l');
        let seed = 7;
        const next = (n: number) => ((seed = (seed * 48271) % 2147483647) % n) - n / 2;
        for (let i = 0; i < 60; i++) {
          const id = i % 3 ? 'k' : 'n';
          drop(b, id, next(500), next(500));
          expect(seen(b, 'l')).toEqual(was);
          expect(inside(b, 'k') && inside(b, 'n')).toBe(true);
        }
      }
    });
    test('goes where it was let go when there is room, or else to the nearest place', () => {
      const b = board([lake({ shape: SQUARE }), kid('k', 60, 220)]);
      drop(b, 'k', 100, 50);
      expect(must(b, 'k')).toMatchObject({ x: 160, y: 270 });
      drop(b, 'k', 200, 0); // 60 over the edge
      const { x, y } = must(b, 'k');
      expect(x).toBeGreaterThan(280);
      expect(x).toBeLessThanOrEqual(292);
      expect(Math.abs(y - 270)).toBeLessThan(10);
    });
    test('a shape drawn larger for its contents stays as large as it is seen', () => {
      const b = board([lake({ w: 120, h: 120 }), kid('k', 0, 0), kid('n', 300, 200)]),
        was = seen(b, 'l'),
        other = seen(b, 'n');
      drop(b, 'k', 40, 30);
      const is = seen(b, 'l');
      for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(is[k] - was[k])).toBeLessThan(3);
      expect(seen(b, 'n')).toEqual(other);
      for (const [dx, dy] of [
        [-90, 0],
        [0, 80],
        [50, -200],
      ]) {
        // prettier-ignore
        drop(b, 'k', dx, dy);
        expect(seen(b, 'l')).toEqual(is);
      }
      expect(seen(b, 'n')).toEqual(other);
    });
    test('taking the last one out gives the shape its own size again', () => {
      const b = board([lake({ w: 100, h: 100 }), kid('k', 0, 0, { w: 300 })]),
        shut = layout({ ...b, blocks: [b.blocks[0]] }).get('l')!.w;
      drop(b, 'k', 900, 0, null);
      expect(layout(b).get('l')!.w).toBe(shut);
      expect(must(b, 'k').parent).toBeNull();
    });
    test('a shape too small for one more grows for it', () => {
      const b = board([lake({ shape: SQUARE, w: 120, h: 120 }), { id: 'k', title: 'k', x: 600, y: 0, w: 200 }]);
      drop(b, 'k', -480, 150);
      expect(inside(b, 'k')).toBe(true);
    });
  });
  test('shapes are never pushed about and push nothing', () => {
    const b = board([lake(), { id: 'k', title: 'Boat', x: 150, y: 150 }]);
    reflow(b, 'k');
    reflow(b, 'l');
    expect(b.blocks.map((x) => [x.x, x.y])).toEqual([
      [100, 100],
      [150, 150],
    ]);
  });
  test('new and tidied contents land in the shape', () => {
    const b = board([lake(), ...['k', 'n'].map((id) => ({ id, title: id, parent: 'l', x: 0, y: 0, w: 96 }))]);
    arrange(b, 'l');
    expect(inside(b, 'k') && inside(b, 'n')).toBe(true);
    const at = freeSpot(board([lake()]), 'l', 96, 48, 0, 0);
    b.blocks = [b.blocks[0], { ...b.blocks[1], ...at }];
    expect(layout(b).get('l')!.w).toBe(400);
  });
  test('links meet the outline, not the corner of its frame', () => {
    const b = board([lake(), { id: 'k', title: 'Boat', x: 700, y: 700 }], {
        links: [{ from: 'k', to: 'l', dir: '--' }],
      }),
      { x, y } = edges(b, layout(b))[0].dots[1];
    expect(x < 500 && y < 500).toBe(true);
  });
  test('a subgraph is outlined around its contents, or where it was put', () => {
    const b = board([lake({ graph: true }), { id: 'k', title: 'Boat', parent: 'l', x: 900, y: 0 }]),
      a = areaOf(b, 'l')!;
    expect(a.x < 900 && a.x + a.w > 900 && a.w === a.h).toBe(true);
    b.blocks[0].area = { x: 1, y: 2, w: 300 };
    expect(areaOf(b, 'l')).toEqual({ x: 1, y: 2, w: 300, h: 300 });
    expect(areaOf(b, 'k')).toBeNull();
  });
  test('text and JSON with the layout bring it back', () => {
    const b = board([lake({ shape: split(oval(), 1), area: { x: -5, y: 6, w: 300 }, graph: true, note: 'Deep' })]);
    for (const text of [toMarkdown(b, { layout: true }), toJSON(b)]) expect(parse(text).blocks[0]).toEqual(b.blocks[0]);
    expect(toMarkdown(b)).not.toContain('~');
  });
});
