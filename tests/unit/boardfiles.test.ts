import { clean, oval, parse, type Board, type Loose } from '@mindmapper/format';
import { compare, prepare } from '@mindmapper/layout';
import { describe, expect, test } from 'vitest';
import { fileText, plainText, readBoard } from '../../src/core/boardfiles';
import { makeBackup } from '../../src/core/backup';
import * as store from '../../src/core/store';
import { TEMPLATES } from '../../src/core/templates';

const board = (raw: Loose): Board => ({ ...prepare(clean(raw)), id: 'x', updated: 1 }),
  RICH = board({
    name: 'Rich',
    inbox: ['An idea'],
    kinds: [{ name: 'room', color: 'blue', fields: ['size'], tag: true }],
    linkStyles: [{ name: 'door', width: 5 }],
    blocks: [
      { id: 'a', title: 'Hall', kind: 'room', x: 5, y: 7, note: 'Two\nlines', detail: 'Secret', fields: [{ name: 'size', value: '4' }] }, // prettier-ignore
      { id: 'g', title: 'Cellar', graph: true, x: 300, y: 0, shape: oval(), w: 300, h: 200 },
      { id: 'b', title: 'Barrel', parent: 'g', x: 0, y: 0, entrance: true, look: 'label' },
      { id: 'l', title: 'All', x: 0, y: 400, list: { kind: 'room', where: [{ field: 'size', value: '4' }], group: 'size' } }, // prettier-ignore
    ],
    links: [
      { from: 'a', to: 'g', dir: '--', label: 'door' },
      { from: 'a', to: '', end: { x: 40, y: 200 }, dir: '->' },
    ],
  });

describe('a board in a file', () => {
  const boards = [...Object.values(TEMPLATES).map((t) => board(parse(t))), RICH];
  test.each(['a.md', 'a.JSON'])('read back from %s it is the same board', (name) => {
    for (const b of boards) expect(compare(b, readBoard(fileText(b, name))!).items, b.name).toEqual([]);
  });
  test('what an editor does to the ends of lines is no change', () => {
    const text = fileText(RICH, 'a.md');
    expect(plainText('\ufeff' + text.replace(/\n/g, '\r\n'))).toBe(text);
  });
  test('an empty file, other text and a backup are no board', () => {
    store.create({ name: 'One', blocks: [{ id: 'a', title: 'A' }] });
    for (const text of ['', ' \n', '{"a": 1', makeBackup().text]) expect(readBoard(text)).toBeNull();
  });
});
