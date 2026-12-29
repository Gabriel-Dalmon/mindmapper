import { BOARD, put, dump, remove } from '../../src/core/storage';
import { beforeEach, describe, expect, test } from 'vitest';
import { clean } from '../../src/core/formats';
import { carry, howFor, moveOut } from '../../src/core/move';
import { targetOf } from '../../src/core/refs';
import * as store from '../../src/core/store';
import type { Board, Loose } from '../../src/core/types';

const make = (id: string, data: Loose): Board => store.prepare({ ...clean(data), id, updated: 1 });
const plan = () =>
  make('plan', {
    name: 'Plan',
    kinds: [
      { name: 'room', fields: ['size'] },
      { name: 'person', fields: ['age'] },
    ],
    blocks: [
      {
        id: 'v',
        title: 'Vault',
        kind: 'room',
        color: 'blue',
        note: 'Deep',
        graph: true,
        x: 5,
        y: 6,
        fields: [{ name: 'size', value: '4' }],
      },
      {
        id: 'd',
        title: 'Diamond',
        parent: 'v',
        x: 0,
        y: 0,
        detail: 'Fake',
        refs: [
          { board: 'plan', block: 'w', title: 'x' },
          { board: 'plan', block: 'v', title: 'x' },
        ],
      },
      { id: 'b1', title: 'Box', parent: 'v', x: 0, y: 90 },
      { id: 'w', title: 'Watchman', x: 0, y: 300, refs: [{ board: 'plan', block: 'd', title: 'x' }] },
    ],
    links: [
      { from: 'd', to: 'b1', dir: '->', label: 'in' },
      { from: 'w', to: 'v', dir: '->', label: 'guards' },
      { from: 'w', to: 'd', dir: '--', label: 'loves' },
      { from: 'w', to: 'b1', dir: '->', label: 'guards' },
    ],
  });
const town = () => make('town', { name: 'Town', blocks: [{ id: 'b1', title: 'Mill', x: 0, y: 0 }], links: [] });
const far = () =>
  make('far', {
    name: 'Far',
    blocks: [{ id: 'f', title: 'Fan', refs: [{ board: 'plan', block: 'd', title: 'Plan / Diamond' }] }],
  });
const named = (b: Board, title: string) => b.blocks.find((x) => x.title === title)!;
const links = (b: Board) =>
  b.links.map(
    (l) =>
      `${b.blocks.find((x) => x.id === l.from)!.title} ${l.dir} ${b.blocks.find((x) => x.id === l.to)!.title}: ${l.label}`,
  );
beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  for (const b of [plan(), town(), far()]) put(BOARD + b.id, JSON.stringify(b));
  store.open('plan');
});

describe('moving a block to another board', () => {
  test('it goes with all it holds, and leaves a pointer that keeps its links', () => {
    const { here, to, lost } = carry(plan(), ['v'], town(), howFor(plan(), ['v'], false, true));
    expect(new Set(to.blocks.map((b) => b.id)).size).toBe(4);
    const vault = named(to, 'Vault');
    expect(vault).toMatchObject({ note: 'Deep', graph: true, parent: null, fields: [{ name: 'size', value: '4' }] });
    expect(named(to, 'Diamond')).toMatchObject({ parent: vault.id, detail: 'Fake' });
    expect(vault.y).toBeGreaterThan(named(to, 'Mill').y);
    expect(links(to)).toEqual(['Diamond -> Box: in']);
    const left = named(here, 'Vault');
    expect(left).toMatchObject({ id: 'v', kind: 'room', color: 'blue', note: '', fields: [], x: 5, y: 6 });
    expect(left.graph).toBeUndefined();
    expect(left.refs).toEqual([{ board: 'town', block: vault.id, title: 'Town / Vault' }]);
    expect(here.blocks).toHaveLength(2);
    expect(links(here)).toEqual(['Watchman -> Vault: guards', 'Watchman -- Vault: loves']);
    expect(lost).toBe(0);
  });
  test('refs follow in every direction, and only the patterns it uses go along', () => {
    const { here, to } = carry(plan(), ['v'], town(), howFor(plan(), ['v'], false, true)),
      diamond = named(to, 'Diamond');
    expect(diamond.refs).toEqual([
      { board: 'plan', block: 'w', title: 'x' },
      { board: 'town', block: named(to, 'Vault').id, title: 'Town / Vault' },
    ]);
    expect(named(here, 'Watchman').refs).toEqual([{ board: 'town', block: diamond.id, title: 'Town / Diamond' }]);
    expect(to.kinds).toEqual([{ name: 'room', fields: ['size'] }]);
  });
  test('without a pointer nothing stays, and the links that go are counted', () => {
    const { here, lost } = carry(plan(), ['v'], town(), howFor(plan(), ['v'], false, false));
    expect(here.blocks.map((b) => b.title)).toEqual(['Watchman']);
    expect([here.links, lost]).toEqual([[], 3]);
  });
  test('a new board gets the contents, and the block keeps what it says itself', () => {
    const empty = make('new', { name: 'Vault' }),
      { here, to } = carry(plan(), ['v'], empty, howFor(plan(), ['v'], true, true));
    expect(to.blocks.map((b) => [b.title, b.parent])).toEqual([
      ['Diamond', null],
      ['Box', null],
    ]);
    expect(named(here, 'Vault')).toMatchObject({ note: 'Deep', refs: [{ board: 'new', title: 'Vault' }] });
    expect(targetOf([to], named(here, 'Vault').refs![0])?.board.name).toBe('Vault');
    expect(howFor(plan(), ['w'], true, true).contents).toBe(false);
  });
  test('other boards are led there too, and one step each takes it all back', () => {
    const before = dump(BOARD).map((d) => d.raw);
    const did = moveOut(['v'], town(), howFor(plan(), ['v'], false, true))!;
    const [t, f] = ['town', 'far'].map((id) => store.list().find((b) => b.id === id)!);
    expect(f.blocks[0].refs).toEqual([{ board: 'town', block: named(t, 'Diamond').id, title: 'Town / Diamond' }]);
    expect(did.back()).toBe(true);
    store.undo();
    const now = dump(BOARD).map((d) => ({ ...JSON.parse(d.raw!), updated: 1 }));
    expect(now).toEqual(before.map((r) => ({ ...JSON.parse(r!), updated: 1 })));
  });
});
