import { describe, expect, test } from 'vitest';
import { clean } from '../../src/core/formats';
import { nameAs, renameOn, uses } from '../../src/core/rename';
import type { Board, Loose } from '../../src/core/types';

const board = (o: Loose): Board => ({ ...clean(o), id: 'x', updated: 1 });
const block = (id: string, kind: string, fields: Record<string, string> = {}) => ({
  id,
  title: id,
  kind,
  x: 0,
  y: 0,
  fields: Object.entries(fields).map(([name, value]) => ({ name, value })),
});
const make = () =>
  board({
    kinds: [
      { name: 'town', fields: ['size', 'born'], color: 'blue', linked: true },
      { name: 'city', fields: [], look: 'label' },
    ],
    linkStyles: [{ name: 'road', width: 7 }],
    blocks: [
      block('a', 'town', { size: '3' }),
      block('b', 'Town', { size: '4', scale: '9' }),
      block('c', 'city', { Size: '4', scale: '4' }),
    ],
    links: [
      { from: 'a', to: 'b', label: 'Road' },
      { from: 'b', to: 'c', label: 'river' },
    ],
  });

describe('Renaming', () => {
  test('a kind takes its blocks and its place in the theme along', () => {
    const b = make();
    expect(uses([b], 'kind', 'TOWN')).toBe(2);
    renameOn(b, 'kind', 'town', 'village');
    expect(b.blocks.map((k) => k.kind)).toEqual(['village', 'village', 'city']);
    expect(b.kinds!.map((k) => [k.name, k.color])).toEqual([
      ['village', 'blue'],
      ['city', undefined],
    ]);
  });
  test('onto a name that is taken, the two become one and keep its look', () => {
    const b = make();
    renameOn(b, 'kind', 'town', 'city');
    expect(b.kinds).toEqual([{ name: 'city', fields: [], look: 'label' }]);
    expect(uses([b], 'kind', 'city')).toBe(3);
  });
  test('only capitals', () => {
    const b = make();
    renameOn(b, 'kind', 'town', 'Town');
    expect(b.kinds!.map((k) => k.name)).toEqual(['Town', 'city']);
    renameOn(b, 'field', 'size', 'Size');
    expect(b.blocks[2].fields.map((f) => f.name)).toEqual(['Size', 'scale']);
  });
  test('a field, also in what a kind starts with; no value is lost', () => {
    const b = make();
    renameOn(b, 'field', 'size', 'scale');
    expect(b.kinds![0].fields).toEqual(['scale', 'born']);
    expect(b.blocks.map((k) => k.fields)).toEqual([
      [{ name: 'scale', value: '3' }],
      [{ name: 'scale', value: '9, 4' }],
      [{ name: 'scale', value: '4' }],
    ]);
  });
  test('a link label with its style', () => {
    const b = make();
    renameOn(b, 'label', 'road', 'street');
    expect([b.links.map((l) => l.label), b.linkStyles]).toEqual([['street', 'river'], [{ name: 'street', width: 7 }]]);
    expect([nameAs('kind', ' a  (b) '), nameAs('label', ' a  (b) ')]).toEqual(['a b', 'a (b)']);
  });
});
