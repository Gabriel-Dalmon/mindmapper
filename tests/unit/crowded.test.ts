// Two devices put new blocks in the same places of a full board, and make cards larger: after merging nothing lies on
// anything else.
import { clean, find, kidsOf, mergeBoards, type Board } from '@mindmapper/format';
import { layout, reflow, settle } from '@mindmapper/layout';
import { expect, test } from 'vitest';

const W = 190,
  H = 90;
const full = (): Board => ({
  ...clean({
    name: 'Full',
    blocks: Array.from({ length: 60 }, (_, i) => ({
      id: 'b' + (i + 1),
      title: 'Block ' + (i + 1),
      parent: i % 10 ? 'b' + (Math.floor(i / 10) * 10 + 1) : null,
      x: i % 10 ? ((i % 10) % 3) * W : (Math.floor(i / 10) % 3) * 800,
      y: i % 10 ? Math.floor((i % 10) / 3) * H : Math.floor(i / 30) * 700,
    })),
  }),
  id: 'x',
  updated: 1,
});
const overlaps = (b: Board) => {
  const map = layout(b),
    out: string[] = [];
  for (const p of new Set(b.blocks.map((x) => x.parent)))
    for (const [i, a] of kidsOf(b, p).entries())
      for (const c of kidsOf(b, p).slice(i + 1)) {
        const [r, s] = [map.get(a.id)!, map.get(c.id)!];
        if (a.x < c.x + s.w && c.x < a.x + r.w && a.y < c.y + s.h && c.y < a.y + r.h) out.push(`${a.title}/${c.title}`);
      }
  return out;
};
const device = (was: Board, who: string, from: number) => {
  const b = structuredClone(was);
  for (let i = 0; i < 8; i++) {
    const id = 'b' + (61 + i);
    b.blocks.push({ ...b.blocks[1], id, title: `${who} ${i}`, parent: i % 2 ? 'b1' : null, x: 100 + i * 60, y: 250 + i * 40 }); // prettier-ignore
    reflow(b, id);
  }
  find(b, 'b' + from)!.note = 'A long note that takes many lines on the card. '.repeat(6);
  reflow(b, 'b' + from);
  return b;
};
test('new blocks in the same places', () => {
  const was = full();
  settle(was);
  expect(overlaps(was)).toEqual([]);
  const { board, moved } = mergeBoards(was, device(was, 'Here', 5), device(was, 'There', 6));
  expect(board.blocks).toHaveLength(76);
  expect(overlaps(board).length).toBeGreaterThan(5); // or this would show nothing
  for (const id of moved) reflow(board, id);
  expect(overlaps(board)).toEqual([]);
});
test.each(Array.from({ length: 40 }, (_, i) => i + 1))('blocks moved and made larger on both, %i', (s) => {
  let r = s * 7919;
  const rnd = (m: number) => (r = (r * 48271) % 2147483647) % m;
  const was = full();
  settle(was);
  const one = () => {
    const b = structuredClone(was);
    for (let i = 0; i < 3; i++) {
      const x = b.blocks[rnd(60)];
      if (i) {
        x.x += rnd(500) - 250;
        x.y += rnd(400) - 200;
      } else x.note = 'A long note that takes many lines. '.repeat(8);
      reflow(b, x.id);
    }
    return b;
  };
  const { board, moved } = mergeBoards(was, one(), one());
  for (const id of moved) reflow(board, id);
  expect(overlaps(board)).toEqual([]);
  // the other device takes the result as it is
  expect(mergeBoards(was, was, board).moved).toEqual([]);
});
