import { describe, expect, test } from 'vitest';
import { addRelated } from '../../src/core/chain';
import { suggestNames } from '../../src/core/fields';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { part } from '../../src/core/part';
import { toBlocksCSV } from '../../src/core/csv';
import { toJSON } from '../../src/core/json';
import { bringPatterns, dropPattern, followKind, patternOf, setPattern } from '../../src/core/kinds';
import { layout } from '../../src/core/layout';
import { apply, compare } from '../../src/core/merge';
import { quickAdd } from '../../src/core/quickadd';
import * as store from '../../src/core/store';
import type { Board, Loose } from '../../src/core/types';

const CHARACTER = { name: 'character', fields: ['age', 'role'], color: 'lilac' },
  make = (data: Loose = {}): Board => ({
    ...store.prepare(
      clean({ name: 'Cast', blocks: [{ id: 'a', title: 'Mira', kind: 'character' }], kinds: [CHARACTER], ...data }),
    ),
    id: 'cast',
    updated: 1,
  });
const empty = (...names: string[]) => names.map((name) => ({ name, value: '' }));

describe('Patterns on a board', () => {
  test('are left out when there are none, so old boards stay as they were', () => {
    expect(clean({ blocks: [] })).not.toHaveProperty('kinds');
    expect(clean({ blocks: [], kinds: [] })).not.toHaveProperty('kinds');
    expect(clean({ blocks: [], kinds: 'x' })).not.toHaveProperty('kinds');
  });
  test('are repaired instead of trusted', () => {
    const { kinds } = clean({
      kinds: [
        null,
        7,
        { name: ' Big  (city) ', fields: ['a:b', 'AB', '', 4, 'size'], color: 'url(evil)' },
        { name: 'big city', fields: ['other'] },
        { name: 'nothing', fields: [] },
        { name: '', fields: ['x'] },
        { name: 'room', color: '#ABCDEF' },
        { name: 'constructor', fields: ['__proto__'] },
      ],
    });
    expect(kinds).toEqual([
      { name: 'Big city', fields: ['ab', 'size'] },
      { name: 'room', fields: [], color: '#abcdef' },
      { name: 'constructor', fields: ['__proto__'] },
    ]);
  });
  test('fill only blocks without fields', () => {
    const b = make(),
      [mira] = b.blocks;
    followKind(b, mira);
    expect(mira).toMatchObject({ fields: empty('age', 'role'), color: 'lilac' });
    const other = { ...mira, kind: 'CHARACTER ', color: 'blue', fields: [{ name: 'mood', value: '' }] };
    followKind(b, other);
    expect(other).toMatchObject({ color: 'blue', fields: empty('mood') });
  });
  test('are replaced, removed and brought along by kind, whatever the capitals', () => {
    const b = make();
    setPattern(b, { name: 'Character', fields: ['mood'] });
    expect(b.kinds).toEqual([{ name: 'Character', fields: ['mood'] }]);
    bringPatterns(b, { kinds: [CHARACTER, { name: 'room', fields: ['size'] }] });
    expect(b.kinds!.map((k) => k.fields)).toEqual([['mood'], ['size']]);
    dropPattern(b, 'ROOM');
    dropPattern(b, 'character');
    expect(b).not.toHaveProperty('kinds');
  });
  test('come first among suggested names', () => {
    const b = make({
      blocks: [
        { id: 'a', kind: 'character' },
        ...['b', 'c'].map((id) => ({ id, kind: 'character', fields: empty('mood', 'role') })),
      ],
    });
    expect(suggestNames(b, 'a')).toEqual(['age', 'role', 'mood']);
  });
});

describe('Blocks that arrive with a kind', () => {
  test('a chain and a typed list follow the pattern, in one step', () => {
    store.create(make());
    const id = addRelated('a', 'next', 'Tomas', '', (b, from, to) => {
      b.links.push({ id: 'l1', from, to, dir: '->', label: '' });
      return b.links[0];
    });
    expect(store.S.board.blocks.find((b) => b.id === id)).toMatchObject({
      fields: empty('age', 'role'),
      color: 'lilac',
    });
    quickAdd('- Ada (character) {coral}\n- Ben (character)\n  role: cook\n- Cat (character)\n- Inn (place)', {
      root: null,
      into: null,
      centre: { x: 0, y: 0 },
    });
    const by = Object.fromEntries(store.S.board.blocks.map((b) => [b.title, b]));
    expect(by.Ada).toMatchObject({ fields: empty('age', 'role'), color: 'coral' });
    expect(by.Ben.fields).toEqual([{ name: 'role', value: 'cook' }]);
    expect(by.Cat).toMatchObject({ fields: empty('age', 'role'), color: 'lilac' });
    expect(by.Inn.fields).toEqual([]);
    store.undo();
    store.undo();
    expect(store.S.board.blocks).toHaveLength(1);
  });
});

describe('Patterns in exports', () => {
  const odd = [
    CHARACTER,
    { name: 'a: b\\', fields: ['size, in m', 'x {blue}', 'back\\'] },
    { name: 'room', fields: [], color: '#abcdef' },
  ];
  test('come back from JSON and Markdown', () => {
    const b = make({ kinds: odd });
    expect(parse(toJSON(b)).kinds).toEqual(b.kinds);
    expect(parse(toMarkdown(b, { layout: true })).kinds).toEqual(b.kinds);
    expect(toMarkdown(b)).toContain('\nFields of character: age, role\n');
    expect(parse(toMarkdown(b)).kinds).toEqual([{ name: 'character', fields: ['age', 'role'] }, odd[1]]);
    expect(toJSON(b, { layout: false })).not.toContain('lilac');
  });
  test('say nothing when there are none', () => {
    const b = make({ kinds: [] });
    expect(toMarkdown(b)).not.toMatch(/fields of/i);
    expect(JSON.parse(toJSON(b))).not.toHaveProperty('kinds');
  });
  test('a part takes only what its own kinds need', () => {
    expect(part(make({ kinds: odd }), 'a').kinds).toEqual([CHARACTER]);
  });
  test('empty fields go out and come back as empty', () => {
    const b = make();
    followKind(b, b.blocks[0]);
    for (const text of [toJSON(b), toMarkdown(b)]) expect(parse(text).blocks[0].fields).toEqual(empty('age', 'role'));
    expect(toBlocksCSV(b).split('\r\n').slice(0, 2)).toEqual([
      'id,title,kind,parent,path,note,age,role',
      'a,Mira,character,,,,,',
    ]);
  });
});

describe('Reviewing an import', () => {
  test('silence never removes a pattern or its colour', () => {
    const b = make();
    for (const text of [toMarkdown(b), toMarkdown(b, { layout: true }), toJSON(b), '# Cast\n- [a] Mira (character)'])
      expect(compare(b, parse(text)).items).toEqual([]);
  });
  test('new and changed patterns are listed and applied', () => {
    const b = make(),
      p = compare(b, parse('# Cast\nFields of Character: age, goal\nFields of room: size\n- [a] Mira (character)'));
    expect(p.items.map((i) => [i.group, i.title, i.sub, i.on])).toEqual([
      ['changed', 'Fields of Character', 'age, role → age, goal', true],
      ['added', 'Fields of room', 'size', true],
    ]);
    apply(b, p);
    expect(b.kinds).toEqual([
      { name: 'Character', fields: ['age', 'goal'], color: 'lilac' },
      { name: 'room', fields: ['size'] },
    ]);
    expect(b.blocks[0].fields).toEqual([]); // blocks already here are left alone
    expect(patternOf(b, 'ROOM')).toBeDefined();
  });
});

test('empty fields take no room on the map until all is shown, and then one line', () => {
  const size = (fields: Loose[], data: Loose = {}) => {
    const b = make({ blocks: [{ id: 'a', title: 'Mira', kind: 'character', fields }], ...data });
    return layout(b).get('a')!;
  };
  const four = empty('age', 'role', 'goal', 'fear');
  expect(size(four).h).toBe(size([]).h);
  expect(size(four).corner).toBe('');
  expect(size([...four, { name: 'home', value: 'Inn' }]).rows).toEqual(['home: Inn']);
  expect(size([four[0], { name: 'home', value: 'Inn' }, four[1]], { detail: 'full' }).rows).toEqual([
    'home: Inn',
    'age, role:',
  ]);
  expect(size([four[0]], { detail: 'full' }).rows).toEqual(['age:']);
});
