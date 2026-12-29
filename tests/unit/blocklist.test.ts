import { BOARD, get, put, dump, remove } from '../../src/core/storage';
import { beforeEach, describe, expect, test } from 'vitest';
import {
  allRows,
  kindsOf,
  listColumns,
  listCSV,
  listMarkdown,
  pickRows,
  setCell,
  unsetCell,
} from '../../src/core/blocklist';
import { clean } from '../../src/core/formats';
import { project } from '../../src/core/projects';
import * as store from '../../src/core/store';
import type { Board, Loose } from '../../src/core/types';

const save = (id: string, data: Loose) =>
  put(BOARD + id, JSON.stringify(store.prepare({ ...clean(data), id, updated: 1 })));
const board = (id: string): Board => store.list().find((b) => b.id === id)!;
const block = (b: string, id: string) => board(b).blocks.find((x) => x.id === id)!;
const p = () => project('p')!;
const rows = () => allRows(p(), store.list());
const all = { query: '', kind: null, sort: null };
beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  save('one', {
    name: 'One',
    blocks: [
      { id: 'a', title: 'Ann', kind: 'character', fields: [{ name: 'age', value: '30' }] },
      { id: 'm', title: 'Mill', kind: 'place', note: 'Old|new\nwheel' },
    ],
  });
  save('two', {
    name: 'Two',
    blocks: [
      {
        id: 'a',
        title: 'Bob',
        kind: 'Character',
        fields: [
          { name: 'Age', value: '9' },
          { name: 'role', value: '=SUM(1)' },
        ],
      },
      { id: 'c', title: 'Cy', kind: 'character', parent: 'a' },
    ],
  });
  save('three', { name: 'Three', blocks: [{ id: 'x', title: 'Elsewhere', kind: 'character' }] });
  put(
    'blockplan.project.p',
    JSON.stringify({
      id: 'p',
      name: 'P',
      boards: [{ id: 'two' }, { id: 'one' }, { id: 'gone' }],
      kinds: [{ name: 'character', fields: ['motive', 'age'], color: 'lilac' }],
    }),
  );
  store.open('one');
});
describe('A project as one list', () => {
  test('has the blocks of its boards only, in the order of the boards', () => {
    expect(rows().map((r) => r.key)).toEqual(['two/a', 'two/c', 'one/a', 'one/m']);
    expect(kindsOf(rows())).toEqual(['Character', 'place']);
  });
  test('filters by kind whatever the capitals, searches, and sorts numbers as numbers with gaps last', () => {
    const titles = (f: object) => pickRows(rows(), { ...all, ...f }).map((r) => r.b.title);
    expect(titles({ kind: 'character' })).toEqual(['Bob', 'Cy', 'Ann']);
    expect(titles({ query: 'wheel' })).toEqual(['Mill']);
    expect(titles({ kind: 'character', sort: { col: 'f:age', dir: 1 } })).toEqual(['Bob', 'Ann', 'Cy']);
    expect(titles({ kind: 'character', sort: { col: 'f:age', dir: -1 } })).toEqual(['Ann', 'Bob', 'Cy']);
  });
  test('shows what a kind starts with, even where no block has it', () => {
    const names = (kind: string | null) => listColumns(p(), pickRows(rows(), { ...all, kind }), kind).map((c) => c[1]);
    expect(names('character')).toEqual(['Name', 'motive', 'age', 'role', 'Kind']);
    expect(names(null)).toEqual(['Name', 'Kind', 'Age', 'role']);
  });
  test('an edit reaches the open board and any other, and can be taken back', () => {
    const one = setCell('one', 'a', 'f:age', ' 31 '),
      two = setCell('two', 'a', 'f:motive', 'Money');
    expect(store.S.board.blocks[0].fields).toEqual([{ name: 'age', value: '31' }]);
    expect(block('two', 'a').fields.at(-1)).toEqual({ name: 'motive', value: 'Money' });
    if (!one || !two) throw new Error('not saved');
    expect([unsetCell(two), unsetCell(one)]).toEqual([true, true]);
    expect(block('two', 'a').fields).toHaveLength(2);
    expect(block('one', 'a').fields[0].value).toBe('30');
    setCell('one', 'a', 'title', 'Anna');
    expect(unsetCell(one)).toBe(false);
  });
  test('nothing typed changes nothing, a new kind brings its fields, a missing block is refused', () => {
    const before = get(BOARD + 'two');
    expect(setCell('two', 'c', 'f:motive', '  ')).toBeNull();
    expect(setCell('two', 'c', 'title', 'Cy')).toBeNull();
    expect(get(BOARD + 'two')).toBe(before);
    expect(setCell('two', 'zz', 'title', 'x')).toBe(false);
    setCell('one', 'm', 'kind', 'character');
    expect(block('one', 'm')).toMatchObject({
      color: 'lilac',
      fields: [
        { name: 'motive', value: '' },
        { name: 'age', value: '' },
      ],
    });
  });
  test('becomes a table for a spreadsheet or an AI', () => {
    const list = pickRows(rows(), all),
      cols = listColumns(p(), list, null);
    expect(listCSV(list, cols).split('\r\n').slice(0, 2)).toEqual([
      'board,id,title,kind,note,Age,role',
      "Two,a,Bob,Character,,9,'=SUM(1)",
    ]);
    const md = listMarkdown('P', list, cols).split('\n');
    expect(md[2]).toBe('| Name | Kind | Age | role | Note | Board |');
    expect(md[7]).toBe('| Mill | place |  |  | Old\\|new<br>wheel | One |');
  });
});
