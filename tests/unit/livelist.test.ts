import { beforeEach, describe, expect, test } from 'vitest';
import {
  clean,
  toJSON,
  grouped,
  listed,
  readList,
  writeList,
  parse,
  toMarkdown,
  part,
  renameOn,
  must,
  waysInto,
  type Board,
  type LiveList,
  type Loose,
} from '@mindmapper/format';
import { prepare, ENTRY, layout, compare } from '@mindmapper/layout';
import { addToList } from '../../src/core/addtolist';
import { createProject } from '../../src/core/projects';
import * as store from '../../src/core/store';

const quest = (id: string, status: string, more: Loose = {}) => ({
  id,
  title: 'Quest ' + id,
  kind: 'Quest',
  fields: [{ name: 'status', value: status }],
  ...more,
});
const make = (list: LiveList, more: Loose = {}): Board => ({
  ...prepare(
    clean({
      name: 'Saga',
      blocks: [
        { id: 'town', title: 'Town' },
        { id: 'list', title: 'To do', parent: 'town', list, ...more },
        quest('b', 'open', { parent: 'town' }),
        quest('a', 'Open'),
        quest('c', 'done', { parent: 'town' }),
        quest('d', ''),
      ],
    }),
  ),
  id: 'saga',
  updated: 1,
});
const ids = (b: Board) => listed(b, must(b, 'list')).map((x) => x.b.id);

describe('a live list', () => {
  beforeEach(() => localStorage.clear?.());
  test('takes blocks by kind, field and place', () => {
    expect(ids(make({}))).toEqual(['town', 'b', 'a', 'c', 'd']);
    expect(ids(make({ kind: 'quest' }))).toEqual(['b', 'a', 'c', 'd']);
    expect(ids(make({ kind: 'quest', where: [{ field: 'Status', value: 'open' }] }))).toEqual(['b', 'a']);
    expect(ids(make({ kind: 'quest', where: [{ field: 'status', value: 'done', not: true }] }))).toEqual([
      'b',
      'a',
      'd',
    ]);
    expect(ids(make({ kind: 'quest', where: [{ field: 'status' }] }))).toEqual(['b', 'a', 'c']);
    expect(ids(make({ kind: 'quest', where: [{ field: 'status', not: true }] }))).toEqual(['d']);
    expect(ids(make({ from: 'around' }))).toEqual(['b', 'c']);
    expect(ids(make({ from: 'inside' }))).toEqual([]);
  });
  test('sorts by name or by what it shows', () => {
    expect(ids(make({ kind: 'quest', sort: 'name' }))).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(make({ kind: 'quest', show: 'status', sort: 'shown' }))[0]).toBe('c');
  });
  test('takes several conditions, and either of two values of one field', () => {
    const who = (b: Board, id: string, name: string) => must(b, id).fields.push({ name: 'who', value: name }),
      b = make({
        kind: 'quest',
        where: [
          { field: 'status', value: 'open' },
          { field: 'who', value: 'Ada' },
        ],
      });
    who(b, 'a', 'Ada');
    who(b, 'b', 'Bo');
    who(b, 'c', 'Ada');
    expect(ids(b)).toEqual(['a']);
    must(b, 'list').list = {
      where: [
        { field: 'status', value: 'open' },
        { field: 'status', value: 'done' },
      ],
    };
    expect(ids(b)).toEqual(['b', 'a', 'c']);
    must(b, 'list').list = { where: [{ field: 'status', value: 'open', not: true }, { field: 'status' }] };
    expect(ids(b)).toEqual(['c']);
  });
  test('a rule with its one condition beside the rest is still read', () => {
    const old = { kind: 'quest', field: 'status', value: 'open', not: true },
      list = { kind: 'quest', where: [{ field: 'status', value: 'open', not: true }] };
    expect(must(make(old), 'list').list).toEqual(list);
    expect(clean({ blocks: [{ id: 'x', list: readList('kind "quest" where "status" is not "open"') }] }).blocks[0].list).toEqual(list); // prettier-ignore
  });
  test('groups by what a field says, whatever the capitals, those without it last', () => {
    const b = make({ kind: 'quest', group: 'status' }),
      groups = grouped(listed(b, must(b, 'list')));
    expect(groups.map((g) => [g.name, g.entries.map((x) => x.b.id)])).toEqual([
      ['open', ['b', 'a']],
      ['done', ['c']],
      ['', ['d']],
    ]);
    expect(toMarkdown(b)).toContain('    = open\n    =   [b] Quest b\n    =   [a] Quest a\n    = done\n');
    for (const text of [toMarkdown(b), toJSON(b)]) expect(parse(text).blocks).toHaveLength(b.blocks.length);
    const lines = layout(b).get('list')!.listed!.lines,
      heads = lines.filter((l) => l.head);
    expect(heads.map((l) => l.text)).toEqual(['open 2', 'done 1', 'No status 1']);
    expect(new Set(heads.map((l) => l.x)).size).toBeGreaterThan(1); // side by side
  });
  test('a block added to it has what it asks for', () => {
    const start = (list: LiveList) => store.create({ ...make(list), id: undefined }),
      last = () => store.S.board.blocks.at(-1)!;
    start({
      from: 'around',
      kind: 'Quest',
      where: [
        { field: 'status', value: 'open' },
        { field: 'who', value: 'Ada' },
      ],
    });
    expect(addToList('list', 'New one')).toMatchObject({ taken: true });
    expect(last()).toMatchObject({ title: 'New one', kind: 'Quest', parent: 'town' });
    expect(Object.fromEntries(last().fields.map((f) => [f.name, f.value]))).toMatchObject({
      status: 'open',
      who: 'Ada',
    });
    start({ kind: 'Quest', group: 'status' });
    expect(addToList('list', 'Ready', 'done').taken).toBe(true);
    expect(last().fields).toContainEqual({ name: 'status', value: 'done' });
    start({ where: [{ field: 'who' }] });
    expect(addToList('list', 'Nobody').taken).toBe(false);
  });
  test('its rule survives a line of text, whatever the names', () => {
    const odd: LiveList = {
      from: 'project',
      kind: 'sort "name"',
      where: [
        { field: 'is not', value: 'a\\b', not: true },
        { field: 'where "x" is "y"' },
        { field: 'and', not: true },
      ],
      show: 'kind',
      group: 'sort name',
    };
    expect(clean({ blocks: [{ id: 'x', list: readList(writeList(odd)) }] }).blocks[0].list).toEqual(odd);
    expect(clean({ blocks: [{ id: 'x', list: readList('') }] }).blocks[0].list).toEqual({});
    expect(clean({ blocks: [{ id: 'x', list: 'nonsense' }] }).blocks[0].list).toBeUndefined();
  });
  test('is exported as a rule and a plain list, and read back without the list', () => {
    const b = make({ kind: 'Quest', where: [{ field: 'status', value: 'open' }], show: 'status' }),
      text = toMarkdown(b);
    expect(text).toContain('=list kind "Quest" where "status" is "open" show "status"\n    = [b] Quest b: open\n');
    for (const back of [parse(text), parse(toMarkdown(b, { layout: true })), parse(toJSON(b))]) {
      expect(back.blocks).toHaveLength(b.blocks.length);
      expect(must(back, 'list')).toMatchObject({ list: must(b, 'list').list, fields: [], note: '' });
      expect(compare(b, back)).toMatchObject({ items: [] });
    }
    expect(JSON.parse(toJSON(b)).blocks[1].listed[0]).toEqual({ id: 'b', title: 'Quest b', status: 'open' });
  });
  test('exported on its own it still lists what the board holds', () => {
    const b = make({ kind: 'quest', where: [{ field: 'status', value: 'done' }] });
    expect(toMarkdown(part(b, 'list'))).toContain('= [c] Quest c');
  });
  test('field names that look like its lines stay fields', () => {
    const b = clean({ blocks: [{ id: 'x', title: 'X', fields: [{ name: '= a', value: '1' }, { name: '=list', value: '2' }] }] }); // prettier-ignore
    expect(parse(toMarkdown(b)).blocks[0].fields).toEqual(b.blocks[0].fields);
  });
  test('a renamed kind or field is renamed in the rule', () => {
    const b = make({ kind: 'quest', where: [{ field: 'status', value: 'open' }], show: 'status' });
    renameOn(b, 'kind', 'Quest', 'Task');
    renameOn(b, 'field', 'status', 'state');
    expect(ids(b)).toEqual(['b', 'a']);
  });
  test('looks at every board of the project, also when two lists look at each other', () => {
    const save = (id: string) =>
      store.create(
        { name: id, blocks: [quest('q' + id, 'open', { x: undefined }), { id: 'list', title: 'All', list: { from: 'project', kind: 'quest' } }] },
        id,
      ); // prettier-ignore
    save('one');
    save('two');
    createProject('Both', ['one', 'two']);
    store.open('one');
    expect(listed(store.S.board, must(store.S.board, 'list')).map((x) => [x.board.name, x.b.id])).toEqual([
      ['one', 'qone'],
      ['two', 'qtwo'],
    ]);
    expect(toMarkdown(store.S.board)).toContain('= Quest qtwo (two)');
  });
  test('its card grows with it and moves what is below aside', () => {
    store.create({
      name: 'Grow',
      blocks: [
        { id: 'list', title: 'All', x: 0, y: 0, list: { kind: 'quest' } },
        { id: 'under', title: 'Under', x: 0, y: 100 },
        quest('a', '', { x: 900, y: 0 }),
      ],
    });
    const high = () => layout(store.S.board).get('list')!.h,
      was = high();
    store.change((b) => {
      for (const id of ['b', 'c'])
        b.blocks.push({ ...structuredClone(must(b, 'a')), id, x: 900 + b.blocks.length * 200 });
    });
    expect(high()).toBe(was + 2 * ENTRY);
    expect(must(store.S.board, 'under').y).toBeGreaterThanOrEqual(high());
  });
});

describe('entrances', () => {
  const b = clean({
    blocks: [
      { id: 'g', title: 'Castle', graph: true },
      { id: 'gate', title: 'Gate', parent: 'g', entrance: true },
      { id: 'hall', title: 'Hall', parent: 'g' },
      { id: 'door', title: 'Door', parent: 'hall', entrance: true },
      { id: 'h', title: 'Hut', graph: true },
      { id: 'in', title: 'Inside', parent: 'h' },
    ],
  });
  test('are all that walking into a subgraph shows, when there are any', () => {
    expect(waysInto(b, must(b, 'g')).map((k) => k.id)).toEqual(['gate', 'door']);
    expect(waysInto(b, must(b, 'h')).map((k) => k.id)).toEqual(['in']);
  });
  test('go through the formats', () => {
    for (const text of [toMarkdown(b), toMarkdown(b, { layout: true }), toJSON(b)])
      expect(parse(text).blocks.map((k) => !!k.entrance)).toEqual(b.blocks.map((k) => !!k.entrance));
  });
});
