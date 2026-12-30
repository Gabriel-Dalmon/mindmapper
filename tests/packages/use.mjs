// Uses the built packages the way another program would: in plain Node, without a browser, the app or its sources.
// Run after `npm run build:packages`.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
// the command line, on a real file
const dir = mkdtempSync(join(tmpdir(), 'mindmapper-')),
  file = join(dir, 'plan.md'),
  bin = join('node_modules', '.bin', 'mindmapper');
try {
  writeFileSync(file, PLAN);
  assert.match(execFileSync(bin, ['set', file, 'Hall', 'status=open'], { encoding: 'utf8' }), /Changed \[b\] Hall/);
  assert.match(readFileSync(file, 'utf8'), /= \[b\] Hall/); // the live list in it follows
  assert.match(execFileSync(bin, ['show', '-'], { encoding: 'utf8', input: PLAN }), /Kitchen/);
  const piped = spawnSync(bin, ['add', '-', 'Attic'], { encoding: 'utf8', input: PLAN });
  assert.match(piped.stdout, /Attic/);
  assert.doesNotMatch(piped.stdout, /Added/);
  const gone = spawnSync(bin, ['show', join(dir, 'none.md')], { encoding: 'utf8' });
  assert.equal(gone.status, 1);
  assert.match(gone.stderr, /is not there/);

  // the skill's example has nothing wrong with it
  const skill = join('skills', 'mindmapper');
  const example = readFileSync(join(skill, 'SKILL.md'), 'utf8').match(/```markdown\n([\s\S]*?)```/)[1];
  writeFileSync(file, example);
  execFileSync(bin, ['check', file]);
  assert.match(execFileSync(bin, ['review', file], { encoding: 'utf8' }), /Nothing stands out/);

  // what people install stands on its own
  const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { encoding: 'utf8' }),
    { version } = JSON.parse(readFileSync(join('packages', 'cli', 'package.json'), 'utf8'));
  npm('run', 'build:cli');
  npm('install', '-g', '--offline', '--prefix', dir, resolve('dist', 'mindmapper-cli.tgz'));
  const installed = process.platform === 'win32' ? dir : join(dir, 'bin');
  const run = (...args) =>
    execFileSync(join(installed, 'mindmapper'), args, { encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(run('--version'), `Mindmapper command line ${version}\n`);
  assert.match(run('review', file), /Nothing stands out/);
} finally {
  rmSync(dir, { recursive: true });
}
console.log('packages work on their own');
