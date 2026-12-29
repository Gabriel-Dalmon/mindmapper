import { BOARD, put, dump, remove } from '../../src/core/storage';
import { beforeEach, describe, expect, test } from 'vitest';
import { clean } from '../../src/core/formats';
import { accept, ignore, mentionAt, named, suggestions, unaccept, unignore } from '../../src/core/mentions';
import { pathBetween } from '../../src/core/path';
import { kept, tagged, untold } from '../../src/core/tags';
import * as store from '../../src/core/store';
import type { Loose } from '../../src/core/types';

const save = (id: string, data: Loose) =>
  put(BOARD + id, JSON.stringify(store.prepare({ ...clean(data), id, updated: 1 })));
const all = () => ['world', 'cast'].map((id) => store.list().find((b) => b.id === id)!);
beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  save('world', {
    name: 'World',
    blocks: [
      {
        id: 'm',
        title: 'Old mill',
        note: 'Élise hides here. Kayla does not. The guard sleeps.',
        fields: [{ name: 'owner', value: 'kay' }],
      },
      { id: 'i', title: 'Inn', note: 'Next to the old mill', parent: 'm' },
      { id: 'g1', title: 'Guard' },
      { id: 'g2', title: 'Guard' },
    ],
  });
  save('cast', {
    name: 'Cast',
    blocks: [
      { id: 'k', title: 'Kay' },
      { id: 'e', title: 'Elise', note: 'Loves Kay' },
    ],
    links: [{ from: 'k', to: 'e' }],
  });
  store.open('world');
});
describe('Mentions', () => {
  test('begin at an @ that starts a word', () => {
    const at = (t: string) => mentionAt(t, t.length);
    expect(at('Ask @old mi')).toEqual({ from: 4, query: 'old mi' });
    expect(at('@')).toEqual({ from: 0, query: '' });
    expect([at('me@home'), at('@ a'), at('@a\nb'), mentionAt('@Kay', 0)]).toEqual([null, null, null, null]);
  });
  test('offer names that go on from it, this board first, never the block itself', () => {
    const titles = (q: string) => named(all(), q, { board: 'world', block: 'm' }).map((p) => p.b.title);
    expect(titles('k')).toEqual(['Kay']);
    expect(titles('EL')).toEqual(['Elise']);
    expect(titles('mill')).toEqual([]);
    expect(titles('gu')).toEqual(['Guard', 'Guard']);
  });
});
describe('Names in a note', () => {
  const kay = { board: 'cast', block: 'k', title: 'Cast / Kay' },
    mill = { board: 'w', block: 'm', title: 'A / B / Old mill' },
    refs = [kay, mill];
  test('lead somewhere when a ref stands behind them, over a line end too', () => {
    expect(tagged('Ask @Kay at @Old\nmill, not @Kayla or me@Kay', refs)).toEqual([
      'Ask ',
      { text: '@Kay', ref: kay },
      ' at ',
      { text: '@Old\nmill', ref: mill },
      ', not @Kayla or me@Kay',
    ]);
    expect(tagged('@Kay')).toEqual(['@Kay']);
  });
  test('need no mark, and take their ref along when they go', () => {
    const b = { note: 'Ask @Kay', detail: '', refs };
    expect(untold(b)).toEqual([mill]);
    expect(kept(b, { note: 'Ask @Ka', detail: '' })).toEqual([mill]);
    expect(kept(b, { note: 'Ask @Kay!', detail: '' })).toEqual(refs);
    expect(kept(b, { note: '', detail: '@Kay' })).toEqual(refs);
  });
});
describe('Suggested links', () => {
  const pairs = () => suggestions(all()).map((s) => `${s.from.b.title} > ${s.to.b.title}`);
  test('are whole names in notes and fields, not already joined, and never doubtful ones', () => {
    expect(pairs().sort()).toEqual(['Old mill > Elise', 'Old mill > Kay']); // not Kayla, Guard, a parent, or a linked one
    expect(suggestions(all(), { board: 'cast', block: 'e' })).toEqual([]);
  });
  test('can be taken, ignored, and taken back', () => {
    const [a, b] = suggestions(all());
    accept(a);
    expect(store.S.board.blocks[0].refs).toHaveLength(1);
    ignore(b.key);
    expect(pairs()).toEqual([]);
    unignore(b.key);
    unaccept(a);
    expect(pairs()).toHaveLength(2);
    expect(store.S.board.blocks[0].refs).toBeUndefined();
  });
});
describe('Paths', () => {
  const b = clean({
    blocks: ['a', 'b', 'c', 'd', 'z'].map((id) => ({ id, title: id, parent: id === 'd' ? 'c' : null })),
    links: [
      { from: 'a', to: 'b', dir: '->', label: 'door' },
      { from: 'c', to: 'b', dir: '->' },
    ],
  });
  const way = (x: string, y: string, arrows = false) =>
    pathBetween(b, x, y, arrows)
      ?.map((l) => l.id)
      .join('');
  test('take the fewest steps, in and out of blocks too', () => {
    expect(way('a', 'd')).toBe('abcd');
    expect(pathBetween(b, 'a', 'b')).toEqual([
      { id: 'a', how: '' },
      { id: 'b', how: 'door', link: 'l1' },
    ]);
    expect(way('a', 'a')).toBe('a');
  });
  test('follow arrows only forwards when asked, and say when there is none', () => {
    expect(way('a', 'd', true)).toBeUndefined();
    expect(way('d', 'b', true)).toBe('dcb');
    expect(way('a', 'z')).toBeUndefined();
  });
});
