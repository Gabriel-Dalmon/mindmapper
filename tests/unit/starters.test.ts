import { BOARD, put, dump, remove } from '../../src/core/storage';
import { beforeEach, expect, test } from 'vitest';
import { makeBackup, readBackup, restoreBoards } from '../../src/core/backup';
import { clean } from '../../src/core/formats';
import { project } from '../../src/core/projects';
import { removeStarter, saveStarter, starters, startFrom } from '../../src/core/starters';
import * as store from '../../src/core/store';
import type { Loose } from '../../src/core/types';

const save = (id: string, data: Loose) =>
  put(BOARD + id, JSON.stringify(store.prepare({ ...clean(data), id, updated: 1 })));
beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  save('world', {
    name: 'World',
    blocks: [
      {
        id: 'm',
        title: 'Mill',
        note: 'Secret',
        fields: [{ name: 'ruler', value: 'Ann' }],
        refs: [
          { board: 'cast', block: 'k', title: 'Cast / Kay' },
          { board: 'far', title: 'Far' },
        ],
      },
    ],
  });
  save('cast', { name: 'Cast', blocks: [{ id: 'k', title: 'Kay' }], inbox: ['idea'] });
  put(
    'blockplan.project.p',
    JSON.stringify({
      id: 'p',
      name: 'Tale',
      boards: [{ id: 'world', x: 5, y: 6 }, { id: 'cast' }],
      kinds: [{ name: 'place', fields: ['ruler'] }],
    }),
  );
  store.open('world');
});
test('a project starts from the structure of another, with links between its own boards', () => {
  expect(saveStarter(project('p')!, store.list(), 'Campaign', true)).toBe(true);
  expect(store.list()).toHaveLength(2); // nothing takes its boards for boards
  const [t] = starters(),
    did = startFrom(t)!,
    p = project(did.id)!;
  expect(p).toMatchObject({ name: 'Campaign', kinds: [{ name: 'place', fields: ['ruler'] }] });
  expect(p.boards[0]).toMatchObject({ x: 5, y: 6 });
  const [world, cast] = p.boards.map((m) => store.list().find((b) => b.id === m.id)!);
  expect(world.blocks[0]).toMatchObject({ title: 'Mill', note: '', fields: [{ name: 'ruler', value: '' }] });
  expect(world.blocks[0].refs).toEqual([{ board: cast.id, block: 'k', title: 'Cast / Kay' }]);
  expect(cast.inbox).toEqual([]);
  expect(store.list().find((b) => b.id === 'world')!.blocks[0].note).toBe('Secret');
  did.back();
  expect(store.list()).toHaveLength(2);
  expect(project(did.id)).toBeNull();
});
test('templates are in the backup and come back, beside one that differs', () => {
  saveStarter(project('p')!, store.list(), 'Campaign', false);
  const { text, count } = makeBackup(),
    [t] = starters();
  expect(count.starters).toBe(1);
  const read = () => {
    const got = readBackup(text);
    if ('error' in got) throw new Error(got.error);
    return got.kits;
  };
  expect(read()[0]).toMatchObject({ same: true, on: false });
  put('blockplan.starter.' + t.id, JSON.stringify({ ...t, name: 'Other' }));
  restoreBoards([], [], read());
  expect(starters().map((x) => x.name)).toEqual(['Campaign (restored)', 'Other']);
  starters().forEach((x) => removeStarter(x.id));
  expect(read()[0].on).toBe(true);
  restoreBoards([], [], read());
  expect(starters()).toEqual([t]);
});
test('a damaged template is passed over', () => {
  put('blockplan.starter.a', '{');
  put('blockplan.starter.b', '{"name":"Empty","boards":[{"id":"x"}],"content":"no"}');
  expect(starters()).toEqual([]);
});
