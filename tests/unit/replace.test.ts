import { expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { replaceOn, spotted, type Wanted } from '../../src/core/replace';
import { tagged } from '../../src/core/tags';
import type { Board } from '../../src/core/types';

const want = (find: string, to = '', whole = false): Wanted => ({ find, to, whole });
const make = (): Board => ({
  ...clean({
    name: 'Port',
    blocks: [
      { id: 'a', title: 'Port Royal', fields: [{ name: 'port', value: 'the PORT' }, { name: 'n', value: '=sum' }] },
      { id: 'b', title: 'Sam', note: 'Lives in @Port Royal.\nImportant: ports.', detail: 'Hates the port', refs: [{ board: 'x', block: 'a', title: 'Port / Port Royal' }] },
    ],
    links: [{ from: 'a', to: 'b', dir: '->', label: 'port of call' }],
    inbox: ['A new port'],
  }),
  id: 'x',
  updated: 1,
}); // prettier-ignore

test('finds every text that can be replaced, and counts', () => {
  const all = spotted(make(), want('port'));
  expect(all.map((p) => [p.part, p.count])).toEqual([
    ['Name', 1],
    ['port', 1],
    ['Note', 3],
    ['Hidden note', 1],
    ['Link', 1],
    ['Idea', 1],
  ]);
  expect(spotted(make(), want('port', '', true)).find((p) => p.part === 'Note')!.count).toBe(1);
  expect(spotted(make(), want('  '))).toEqual([]);
});
test('replaces them, keeps a capital at the start and mentions leading where they did', () => {
  const b = make();
  replaceOn(b, want('port', 'harbour ', true));
  expect(b.blocks[0].title).toBe('Harbour Royal');
  expect(b.blocks[0].fields[0]).toEqual({ name: 'port', value: 'the Harbour' });
  expect(b.blocks[1].note).toBe('Lives in @Harbour Royal.\nImportant: ports.');
  expect(b.blocks[1].refs![0].title).toBe('Port / Harbour Royal');
  expect(tagged(b.blocks[1].note, b.blocks[1].refs).some((p) => typeof p !== 'string')).toBe(true);
  expect(b.links[0].label).toBe('harbour of call');
  expect(b.inbox).toEqual(['A new harbour']);
});
test('replaces only in one place when asked', () => {
  const b = make(),
    [first] = spotted(b, want('port'));
  replaceOn(b, want('port', 'Fort'), first.key);
  expect(b.blocks[0].title).toBe('Fort Royal');
  expect(b.links[0].label).toBe('port of call');
});
test('accents do not matter, and what is not found stays as it was', () => {
  const b = {
    ...make(),
    ...clean({
      blocks: [
        { id: 'a', title: 'Café  noir' },
        { id: 'b', title: 'Tea' },
      ],
    }),
  };
  replaceOn(b, want('cafe', 'bar'));
  expect(b.blocks.map((k) => k.title)).toEqual(['Bar noir', 'Tea']);
});
