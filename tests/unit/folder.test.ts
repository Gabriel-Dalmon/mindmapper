import {
  folderOf,
  folderText,
  mergeFolder,
  onlyBoard,
  readFolder,
  type Folder,
  type Project,
} from '@mindmapper/format';
import { beforeEach, describe, expect, test } from 'vitest';
import { textOf } from '../../src/core/boardfiles';
import { createProject, leaveToProject, project, saveProject, withPatterns } from '../../src/core/projects';
import * as store from '../../src/core/store';

const P: Project = {
    id: 'p',
    name: 'Saga',
    updated: 1,
    kinds: [
      { name: 'place', fields: ['ruler'], color: 'blue', linked: true },
      { name: 'person', fields: [], color: 'green' },
    ],
    boards: [{ id: 'a', x: 1, y: 2 }, { id: 'b' }],
  },
  FILES = new Map([
    ['a', 'A.md'],
    ['b', 'B.md'],
  ]),
  file = (p: Project = P) => readFolder(folderText(folderOf(p, FILES)))!;

describe('the file of a project', () => {
  test('comes back as it was written', () => {
    expect(file()).toEqual(folderOf(P, FILES));
    const marked = folderOf(P, FILES, new Set(['a']));
    expect(marked.boards.map((b) => b.named)).toEqual([true, undefined]);
    expect(readFolder(folderText(marked))).toEqual(marked);
    expect(mergeFolder(P, null, file())).toEqual({ project: P, over: [] });
  });
  test('anything else is none', () => {
    for (const t of ['', '{', '[]', 'null', '{"format":"mindmapper"}', '{"format":"mindmapper-folder","id":"a/b"}'])
      expect(readFolder(t)).toBeNull();
    const odd = readFolder('{"format":"mindmapper-folder","id":"p","boards":[null,{"id":"a"},{"id":"a","file":"A.md","x":"1"},{"id":"a","file":"B.md"}]}'); // prettier-ignore
    expect(odd).toMatchObject({ name: 'Untitled project', boards: [{ id: 'a', file: 'A.md' }] });
  });
  test('changes from both sides meet, and the file goes first where they are about the same', () => {
    const was = file(),
      here: Project = { ...P, name: 'Epic', boards: [{ id: 'a', x: 9, y: 9 }, { id: 'b' }] },
      there: Folder = file({
        ...P,
        name: 'Tale',
        kinds: [{ name: 'place', fields: ['ruler', 'size'], color: 'coral', linked: true }],
        linkStyles: [{ name: 'road', width: 4 }],
        boards: [
          { id: 'a', x: 5, y: 5 },
          { id: 'b', x: 7, y: 7 },
        ],
      }),
      { project: got, over } = mergeFolder(here, was, there);
    expect(over).toEqual(['name']);
    // seen from the other device, which has it from its own file, nothing is left to do
    expect(mergeFolder(got, there, there).project).toEqual(got);
    expect(got).toEqual({
      ...P,
      name: 'Tale',
      kinds: [{ name: 'place', fields: ['ruler', 'size'], color: 'coral', linked: true }],
      linkStyles: [{ name: 'road', width: 4 }],
      boards: [
        { id: 'a', x: 5, y: 5 },
        { id: 'b', x: 7, y: 7 },
      ],
    });
  });
});
test('only a file that is a board and nothing more is taken for one', () => {
  expect(onlyBoard('# Isles\n\n- North\n')).not.toBeNull();
  for (const t of [
    '',
    'Just words.',
    '# Notes\n\nSome words.\n\n- Milk\n',
    '# T\nPart of: Saga\n\n- [t] Town\n',
    '{"a":1}',
  ])
    expect(onlyBoard(t), t).toBeNull();
});
describe('themes', () => {
  beforeEach(() => localStorage.clear?.());
  test('a board keeps only what it says differently from its project', () => {
    const id = store.create({ name: 'Vale', blocks: [{ id: 'm', title: 'Mill', kind: 'place' }] }),
      p = project(createProject('Saga', [id]))!;
    saveProject({ ...p, kinds: P.kinds });
    const f = { handle: { name: 'a.md' } as FileSystemFileHandle },
      text = textOf(store.S.board, f);
    expect(text).toContain('Fields of place');
    const all = withPatterns(store.S.board);
    store.change((b) => {
      b.kinds = [...structuredClone(all.kinds!), { name: 'ship', fields: ['crew'] }];
      leaveToProject(b);
    });
    expect(store.S.board.kinds).toEqual([{ name: 'ship', fields: ['crew'] }]);
    expect(textOf(store.S.board, f)).toContain('Fields of ship');
  });
});
