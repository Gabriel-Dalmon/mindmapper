import { BOARD, dump, writeAll, remove } from '../../src/core/storage';
import { describe, expect, test } from 'vitest';
import { makeBackup, readBackup, restoreBoards } from '../../src/core/backup';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { part } from '../../src/core/part';
import { toBlocksCSV } from '../../src/core/csv';
import { toJSON } from '../../src/core/json';
import { toMermaid } from '../../src/core/mermaid';
import { layout } from '../../src/core/layout';
import { apply, compare } from '../../src/core/merge';
import { quickAdd } from '../../src/core/quickadd';
import { pointersTo, targetOf } from '../../src/core/refs';
import { search, targets } from '../../src/core/search';
import * as store from '../../src/core/store';
import type { Board, Loose, Ref } from '../../src/core/types';

const make = (id: string, data: Loose): Board => store.prepare({ ...clean(data), id, updated: 1 });
const house = () =>
  make('house', {
    name: 'House',
    blocks: [
      {
        id: 'a',
        title: 'Attic',
        fields: [{ name: '=> odd', value: '1' }],
        note: 'Dusty',
        refs: [
          { board: 'town', block: 'm', title: 'Town / Mill' },
          { board: 'house', block: 'k', title: 'House / Kitchen' },
          { board: 'town', title: 'Town: old (part)' },
        ],
      },
      { id: 'k', title: 'Kitchen' },
    ],
  });
const refs = (b: { blocks: { id: string; refs?: Ref[] }[] }, id = 'a') => b.blocks.find((x) => x.id === id)?.refs;
const leads = (list?: Ref[]) => list?.map((r) => [r.board, r.block]);
const wipe = () => dump('').forEach(({ id }) => remove(id));
const stored = (id: string): Board => JSON.parse(localStorage.getItem('blockplan.board.' + id)!);

describe('Loading', () => {
  test('keeps good refs and drops the rest', () => {
    const b = clean({
      blocks: [
        {
          id: 'a',
          refs: [
            null,
            'town',
            7,
            { block: 'x', title: 'No board' },
            { board: 5, title: 'A number' },
            { board: '../x', title: 'Bad id' },
            { board: 'town', block: 'a b', title: 'Bad block' },
            { board: 'town', block: 3 },
            { board: 'town', title: ' Town\n ', extra: 1 },
            { board: 'town', title: 'Again' },
            { board: 'town', block: 'm', title: {} },
          ],
        },
        { id: 'b', refs: [] },
        { id: 'c', refs: 'town' },
      ],
    });
    expect(b.blocks[0].refs).toEqual([
      { board: 'town', title: 'Town' },
      { board: 'town', block: 'm', title: 'Untitled' },
    ]);
    expect('refs' in b.blocks[1] || 'refs' in b.blocks[2]).toBe(false);
  });
  test('boards without refs are read, laid out and exported as before', () => {
    const plain = { blocks: [{ id: 'a', title: 'A', note: 'n', detail: 'd' }] };
    for (const detail of ['names', 'summary', 'full']) {
      const [a, b] = [plain, { blocks: [{ ...plain.blocks[0], refs: [] }] }].map((d) => make('x', { ...d, detail }));
      expect(layout(b)).toEqual(layout(a));
      expect(layout(a).get('a')!.marks).toEqual(detail === 'names' ? ['more', 'hidden'] : []);
      for (const t of [toMarkdown(a), toJSON(a), toBlocksCSV(a)]) expect(t).not.toMatch(/=>|refs|points/);
    }
  });
  test('a card with refs has room for its mark at every level of detail', () => {
    for (const detail of ['names', 'summary', 'full']) {
      const r = layout({ ...house(), detail: detail as 'full' }).get('a')!;
      expect(r.marks).toContain('refs');
      expect(r.marksY + 9).toBeLessThanOrEqual(r.h);
    }
  });
});

describe('Out and back', () => {
  test('Markdown, opened as a new board', () => {
    const t = toMarkdown(house());
    expect(t).toContain('  => town/m Town / Mill\n  => this/k House / Kitchen\n  => town Town: old (part)\n');
    const id = store.create(parse(t)),
      b = store.S.board;
    expect(b.blocks[0].fields).toEqual([{ name: '=> odd', value: '1' }]);
    expect(refs(b)).toEqual([
      { board: 'town', block: 'm', title: 'Town / Mill' },
      { board: id, block: 'k', title: 'House / Kitchen' },
      { board: 'town', title: 'Town: old (part)' },
    ]);
  });
  test('JSON, also in the shape boards are stored in', () => {
    for (const t of [toJSON(house()), JSON.stringify(house())]) {
      const id = store.create(parse(t));
      expect(leads(refs(store.S.board))).toEqual([
        ['town', 'm'],
        [id, 'k'],
        ['town', undefined],
      ]);
    }
  });
  test('a part keeps pointing at what was left out of it', () => {
    expect(toMarkdown(part(house(), 'a'))).toContain('=> house/k House / Kitchen');
  });
  test('a renamed target is exported under its new name', () => {
    const b = house();
    b.blocks[1].title = 'Pantry';
    expect(toMarkdown(b)).toContain('=> this/k House / Pantry');
  });
  test('made-up targets do no harm', () => {
    const id = store.create(
      parse('# X\n- [a] A\n  => nowhere/b7 Lost\n  => this/zz\n  => \n  => not an id !\n- [b] B'),
    );
    expect(leads(refs(store.S.board))).toEqual([
      ['nowhere', 'b7'],
      [id, 'zz'],
      ['not', undefined],
    ]);
    for (const r of refs(store.S.board)!) expect(targetOf(store.list(), r)).toBe(null);
  });
  test('an arrow in a plain list is still a name', () => {
    expect(parse('Hall\n=> Kitchen').blocks.map((b) => b.title)).toEqual(['Hall', '=> Kitchen']);
  });
  test('tables get a column, Mermaid nothing', () => {
    const [head, first] = toBlocksCSV(house()).split('\r\n');
    expect(head).toContain('points to');
    expect(first).toContain('Town / Mill; House / Kitchen; Town: old (part)');
    expect(toMermaid(house())).not.toContain('Town');
  });
});

describe('Copies point at themselves', () => {
  test('a copied board', () => {
    const id = store.create({ ...house(), name: 'House copy' });
    expect(refs(store.S.board)).toEqual([
      { board: 'town', block: 'm', title: 'Town / Mill' },
      { board: id, block: 'k', title: 'House copy / Kitchen' },
      { board: 'town', title: 'Town: old (part)' },
    ]);
  });
  test('blocks typed into a board that uses the same ids', () => {
    store.create({ name: 'Open', blocks: [{ id: 'k', title: 'Taken' }] });
    quickAdd('- [a] A\n  => this/k\n- [k] New', { root: null, into: null, centre: { x: 0, y: 0 } });
    const { board } = store.S,
      a = board.blocks.find((b) => b.title === 'A')!;
    expect(a.refs![0].board).toBe(board.id);
    expect(board.blocks.find((b) => b.id === a.refs![0].block)!.title).toBe('New');
  });
  test('a backup kept beside the originals; one that replaces them or is new here stays exact', () => {
    wipe();
    const town = make('town', {
      name: 'Town',
      blocks: [{ id: 'm', title: 'Mill', refs: [{ board: 'house', title: 'House' }] }],
    });
    writeAll([house(), town].map((b) => ({ key: BOARD + b.id, raw: JSON.stringify(b) })));
    store.open('house');
    const { text } = makeBackup();
    for (const how of ['both', 'replace'] as const) {
      const got = readBackup(text);
      if ('error' in got) throw new Error(got.error);
      const { ids } = restoreBoards(got.items.map((i) => ({ ...i, how })))!,
        [h, t] = ['House', 'Town'].map((n) => ids.map(stored).find((b) => b.name.startsWith(n))!);
      expect(leads(refs(h))).toEqual([
        [t.id, 'm'],
        [h.id, 'k'],
        [t.id, undefined],
      ]);
      expect(leads(refs(t, 'm'))).toEqual([[h.id, undefined]]);
      expect(h.id === 'house').toBe(how === 'replace');
    }
    expect(leads(refs(stored('house')))).toEqual(leads(refs(house())));
    wipe();
    const fresh = readBackup(text);
    if ('error' in fresh) throw new Error(fresh.error);
    restoreBoards(fresh.items);
    expect(stored('house').blocks).toEqual(house().blocks);
  });
});

describe('Reviewing an edited copy', () => {
  const review = (b: Board, edit: (t: string) => string) => compare(b, parse(edit(toMarkdown(b))));
  test('an untouched export differs in nothing, whatever the names', () => {
    for (const layout of [true, false])
      expect(compare(house(), parse(toMarkdown(house(), { layout }))).items).toEqual([]);
    expect(compare(house(), parse(toJSON(house()))).items).toEqual([]);
    expect(review(house(), (t) => t.replace('town/m Town / Mill', 'town/m Something')).items).toEqual([]);
  });
  test('refs left out are listed, and stay unless ticked', () => {
    const b = house(),
      p = review(b, (t) => t.replace(/^ *=> .*\n/gm, ''));
    expect(p.items.map((i) => [i.group, i.title, i.on])).toEqual([
      ['removed', 'Attic: shortcut to Town / Mill', false],
      ['removed', 'Attic: shortcut to Kitchen', false],
      ['removed', 'Attic: shortcut to Town: old (part)', false],
    ]);
    apply(b, p);
    expect(refs(b)).toEqual(refs(house()));
    p.items[1].on = true;
    apply(b, p);
    expect(leads(refs(b))).toEqual([
      ['town', 'm'],
      ['town', undefined],
    ]);
    p.items.forEach((i) => (i.on = true));
    apply(b, p);
    expect('refs' in b.blocks[0]).toBe(false);
  });
  test('new refs come in, also to and from new blocks', () => {
    const b = house(),
      p = review(b, (t) => t.replace(/(- \[k\].*\n)/, '$1  => sea Sea\n  => this/n New\n- [n] New\n  => this/a\n'));
    expect(p.items.map((i) => [i.group, i.sub])).toEqual([
      ['changed', 'shortcut to Sea, shortcut to New'],
      ['added', ''],
    ]);
    apply(b, p);
    const id = b.blocks.find((x) => x.title === 'New')!.id;
    expect(refs(b, 'k')).toEqual([
      { board: 'sea', title: 'Sea' },
      { board: 'house', block: id, title: 'House / New' },
    ]);
    expect(refs(b, id)).toEqual([{ board: 'house', block: 'a', title: 'House / Attic' }]);
  });
  test('a ref to a new block that was not accepted goes with it', () => {
    const b = house(),
      p = review(b, (t) => t.replace(/(- \[k\].*\n)/, '$1  => this/n New\n- [n] New\n'));
    p.items.find((i) => i.group === 'added')!.on = false;
    apply(b, p);
    expect(refs(b, 'k')).toBe(undefined);
  });
  test('renumbered blocks are followed', () => {
    const t = toMarkdown(house()).replace('[k]', '[z]').replace('this/k', 'this/z');
    expect(compare(house(), parse(t)).items).toEqual([]);
  });
});

test('finds what points to a block or a board, and what may be pointed to', () => {
  const town = make('town', {
      name: 'Town',
      blocks: [{ id: 'm', title: 'Mill', refs: [{ board: 'house', title: '' }] }],
    }),
    all = [house(), town],
    from = (board: string, block?: string) => pointersTo(all, { board, block }).map((p) => [p.board.id, p.b.id]);
  expect(from('town', 'm')).toEqual([['house', 'a']]);
  expect(from('town')).toEqual([['house', 'a']]);
  expect(from('house')).toEqual([['town', 'm']]);
  expect(from('house', 'a')).toEqual([]);
  expect(targets(search(all, 'house', 'house'), 'house', 'a')).toEqual([]);
  expect(targets(search(all, 'attic', 'house'), 'house', 'a')).toEqual([]);
  expect(targets(search(all, 'town', 'house'), 'house', 'a')).toMatchObject([{ named: true }]);
});
