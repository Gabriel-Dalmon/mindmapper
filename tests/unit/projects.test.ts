import { beforeEach, describe, expect, test } from 'vitest';
import { makeBackup, readBackup, restoreBoards } from '../../src/core/backup';
import { parse } from '../../src/core/formats';
import {
  atlas,
  boardsIn,
  cleanProject,
  createProject,
  moveBoard,
  patterns,
  project,
  projectOf,
  projects,
  removeProject,
  saveProject,
} from '../../src/core/projects';
import { projectJSON, projectMarkdown, readProject } from '../../src/core/projecttext';
import * as store from '../../src/core/store';

const make = (id: string, more: object) =>
  store.put(store.BOARD + id, JSON.stringify({ id, name: id, updated: 1, blocks: [], links: [], ...more }));
const members = (id: string) => project(id)!.boards.map((b) => b.id);
const wipe = () => {
  for (const k of Object.keys(localStorage)) localStorage.removeItem(k);
};
beforeEach(() => {
  wipe();
  make('world', {
    name: 'World',
    kinds: [{ name: 'place', fields: ['ruler'] }],
    blocks: [
      { id: 'm', title: 'Mill', x: 0, y: 0, refs: [{ board: 'cast', block: 'k', title: 'Old / Name' }] },
      { id: 'n', title: 'Inn', x: 0, y: 90, refs: [{ board: 'cast', title: 'Cast' }] },
    ],
  });
  make('cast', { name: 'Cast', blocks: [{ id: 'k', title: 'Kay', kind: 'person', x: 0, y: 0, detail: 'Spy' }] });
  make('other', { name: 'Other' });
  store.open('world');
});

describe('projects', () => {
  test('a board is in one at most, and Undo puts it back', () => {
    const a = createProject('A', ['world', 'cast'])!,
      b = createProject('B')!;
    const back = moveBoard('cast', b);
    expect([members(a), members(b)]).toEqual([['world'], ['cast']]);
    back();
    expect([members(a), members(b)]).toEqual([['world', 'cast'], []]);
  });
  test('they are not boards, and boards do not know of them', () => {
    const before = store.dump().map((d) => d.raw);
    createProject('A', ['cast', 'other']);
    expect(store.list()).toHaveLength(3);
    expect(store.dump().map((d) => d.raw)).toEqual(before);
  });
  test('what a kind starts with holds for every board, and goes along when a board leaves', () => {
    const a = createProject('A', ['world', 'cast'])!;
    expect(patterns({ id: 'cast' }).kinds).toEqual([{ name: 'place', fields: ['ruler'] }]);
    moveBoard('cast', null);
    expect(store.list().find((b) => b.id === 'cast')!.kinds).toEqual([{ name: 'place', fields: ['ruler'] }]);
    saveProject({ ...project(a)!, kinds: [{ name: 'place', fields: ['ruler', 'size'] }] });
    expect(patterns(store.S.board).kinds![0].fields).toEqual(['ruler', 'size']);
    removeProject(project(a)!);
    expect(store.S.board.kinds![0].fields).toEqual(['ruler', 'size']);
    expect(projectOf('world')).toBeUndefined();
  });
  test('damaged data is survived', () => {
    store.put(store.PROJECT + 'x', '{"na');
    store.put(
      store.PROJECT + 'y',
      '{"boards":[null,{"id":"world","x":"a","y":2},{"id":"world"},{"id":"a b"},{"id":"gone"}]}',
    );
    expect(projects()).toEqual([
      { id: 'y', name: 'Untitled project', updated: 0, boards: [{ id: 'world' }, { id: 'gone' }] },
    ]);
    expect(boardsIn(project('y')!, store.list()).map((b) => b.id)).toEqual(['world']);
    expect(cleanProject(null, 'z').boards).toEqual([]);
  });
});
describe('its map', () => {
  test('a card for each board, and one line between two however many refs there are', () => {
    const a = createProject('A', ['world', 'cast', 'other'])!,
      map = atlas(project(a)!, store.list()),
      cards = map.blocks.filter((b) => !b.parent);
    expect(cards.map((b) => [b.title, !!b.graph, Number.isFinite(b.x)])).toEqual([
      ['World', true, true],
      ['Cast', true, true],
      ['Other', false, true],
    ]);
    expect(new Set(cards.map((b) => `${b.x},${b.y}`)).size).toBe(3);
    expect(map.links).toEqual([{ id: 'l1', from: 'world', to: 'cast', dir: '->', label: '2' }]);
  });
  test('both ways is one line; refs to what is gone or outside are none', () => {
    make('cast', { blocks: [{ id: 'k', title: 'Kay', refs: [{ board: 'world', block: 'm', title: 'x' }] }] });
    make('other', {
      blocks: [
        {
          id: 'o',
          title: 'O',
          refs: [
            { board: 'cast', block: 'zz', title: 'x' },
            { board: 'nowhere', title: 'x' },
          ],
        },
      ],
    });
    const a = createProject('A', ['world', 'cast', 'other'])!,
      { links } = atlas(project(a)!, store.list());
    expect(links.map((l) => [l.from, l.dir, l.to])).toEqual([['world', '<->', 'cast']]);
  });
});
describe('as one text', () => {
  for (const [how, write] of [
    ['Markdown', projectMarkdown],
    ['JSON', projectJSON],
  ] as const)
    test(`${how} comes back as the same boards`, () => {
      const p = project(createProject('Campaign', ['world', 'cast']))!,
        text = write(p, boardsIn(p, store.list()), { layout: true });
      expect(text).toContain('Cast / Kay'); // the present name, not the remembered one
      const got = readProject(how === 'Markdown' ? 'Here it is:\n```markdown\n' + text + '\n```\nEnjoy!' : text)!;
      expect(got.name).toBe('Campaign');
      expect(got.boards.map((b) => [b.id, b.inc.name, b.inc.blocks.length])).toEqual([
        ['world', 'World', 2],
        ['cast', 'Cast', 1],
      ]);
      expect(got.boards[0].inc.blocks[0].refs).toMatchObject([{ board: 'cast', block: 'k' }]);
      expect(got.boards[1].inc.blocks[0]).toMatchObject({ title: 'Kay', kind: 'person', detail: 'Spy' });
    });
  test('hidden notes stay out when asked', () => {
    const p = project(createProject('C', ['cast']))!;
    expect(projectMarkdown(p, boardsIn(p, store.list()), { hidden: false })).not.toContain('Spy');
  });
  test('an AI may write one from nothing; a single board is not a project', () => {
    const got = readProject('Project: Trip\n\n# Days\n- Monday\n\n# Packing\n- Socks\n  count: 4')!;
    expect(got.boards.map((b) => [b.id, b.inc.name])).toEqual([
      [null, 'Days'],
      [null, 'Packing'],
    ]);
    for (const t of [
      '# Plan\n- A\n  Project: x',
      '# Plan\nProject: x\n- A',
      '- Project: x\n- B',
      'Project: x\n- B',
      '{"blocks":[]}',
    ])
      expect(readProject(t)).toBeNull();
    expect(parse('# Plan\n- A\n  Project: x').blocks[0].fields).toEqual([{ name: 'Project', value: 'x' }]);
  });
});
describe('in backups', () => {
  const open = (text: string) => {
    const got = readBackup(text);
    if ('error' in got) throw new Error(got.error);
    return got;
  };
  test('all of it comes back in an empty browser; without projects the file is as before', () => {
    expect(Object.keys(JSON.parse(makeBackup().text))).toEqual(['format', 'version', 'created', 'boards']);
    const a = createProject('A', ['world', 'cast'])!,
      made = makeBackup();
    expect(made.count).toEqual({ boards: 3, templates: 0, projects: 1 });
    wipe();
    const got = open(made.text);
    expect(got.groups.map((g) => [g.project.name, g.on])).toEqual([['A', true]]);
    const did = restoreBoards(got.items, [got.groups[0].project])!;
    expect(did.ids).toHaveLength(3);
    expect(members(a)).toEqual(['world', 'cast']);
    did.back();
    expect(projects()).toEqual([]);
  });
  test('one project alone holds only its boards; copies kept beside the originals join it', () => {
    const a = createProject('A', ['cast'])!,
      { text, count } = makeBackup(project(a)!);
    expect(count).toEqual({ boards: 1, templates: 0, projects: 1 });
    const got = open(text);
    expect(got.groups[0].on).toBe(false);
    restoreBoards([{ ...got.items[0], how: 'both' }], [got.groups[0].project]);
    expect(members(a)).toHaveLength(2);
    expect(boardsIn(project(a)!, store.list()).map((b) => b.name)).toEqual(['Cast', 'Cast (restored)']);
  });
  test('restoring takes no board out of another project', () => {
    const a = createProject('A', ['cast'])!,
      { text } = makeBackup(project(a)!);
    const b = createProject('B')!;
    moveBoard('cast', b);
    restoreBoards([], [open(text).groups[0].project]);
    expect([members(a), members(b)]).toEqual([[], ['cast']]);
  });
});
