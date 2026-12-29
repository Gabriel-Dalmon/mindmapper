// Uses the built packages the way another program would: in plain Node, without a browser, the app or its sources.
// Run after `npm run build:packages`.
import assert from 'node:assert/strict';
import { parse, toJSON, toMarkdown } from '@mindmapper/format';
import { apply, compare, edges, layout, measureWith, prepare } from '@mindmapper/layout';
import { Looking, snap } from '@mindmapper/surface';

const PLAN = `# Plan

## Blocks
- [a] Kitchen (room)
  status: open
- [b] Hall (room)
  - [c] Closet
- [l] To do
  =list kind "room" where "status" is "open"

## Links
- a -> b: door
`;
const board = prepare({ ...parse(PLAN), id: 'plan', updated: 0 });
assert.equal(board.blocks.length, 4);
assert.match(toMarkdown(board), /= \[a\] Kitchen/);
assert.equal(JSON.parse(toJSON(board)).blocks[3].listed[0].id, 'a');

const map = layout(board);
assert.ok([...map.values()].every((r) => r.w > 0 && r.h > 0 && Number.isFinite(r.x)));
assert.equal(edges(board, map).length, 1);
measureWith((text) => text.length * 20);
assert.ok(layout(board).get('a').title.length >= map.get('a').title.length);

// a text comes back changed, and what was there keeps its place
const next = parse(PLAN.replace('Kitchen', 'Galley') + '- b -> c: way\n'),
  { x, y } = board.blocks[0],
  plan = compare(board, next);
apply(board, plan);
assert.deepEqual([board.blocks[0].title, board.blocks[0].x, board.blocks[0].y], ['Galley', x, y]);
assert.equal(board.links.length, 2);

assert.equal(typeof Looking, 'function');
assert.equal(snap({ x: 3, y: 50, w: 10, h: 10 }, [{ x: 0, y: 0, w: 100, h: 10 }], 5).dx, -3);
console.log('packages work on their own');
