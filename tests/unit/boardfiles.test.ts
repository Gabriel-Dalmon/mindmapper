import { run } from '@mindmapper/cli';
import {
  become,
  blank,
  clean,
  fileText,
  isWhole,
  oval,
  parse,
  plainText,
  readBoard,
  type Board,
  type Loose,
} from '@mindmapper/format';
import { compare, prepare } from '@mindmapper/layout';
import { describe, expect, test } from 'vitest';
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
      { id: 'b', title: 'Barrel', parent: 'g', x: 0, y: 0, entrance: true, look: 'label', picture: 'abcdefgh1234' },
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
  test.each(['a.md', 'a.json'])('whatever a board was, %s makes it exactly what the file says', (name) => {
    const text = (b: Board) => fileText(b, name, { pictures: true });
    for (const a of boards)
      for (const b of boards) {
        const it = structuredClone(a),
          inc = readBoard(text(b))!;
        expect(isWhole(inc)).toBe(true);
        become(it, inc, true);
        expect(text(it), `${a.name} to ${b.name}`).toBe(text(b));
      }
    // looks, notes and pictures that were taken off are gone, but pictures only when the file would name them
    const bare = {
      ...RICH,
      blocks: RICH.blocks.map(({ id, title, parent, x, y }) => blank(id, { title, parent, x, y })),
    };
    const [named, not] = [true, false].map((pictures) => {
      const it = structuredClone(RICH);
      become(it, readBoard(fileText(bare, 'a.md'))!, pictures);
      return it;
    });
    expect(text(named)).toBe(text(bare));
    expect(not.blocks.find((b) => b.id === 'b')).toMatchObject({ picture: 'abcdefgh1234' });
  });
  test('a text that says less is not whole', () => {
    for (const t of ['- [a] A', '- A @1,2', '# T\nPart of: X\n\n- [a] A @1,2'])
      expect(isWhole(readBoard(t)!), t).toBe(false);
  });
  test.each(['a.md', 'a.json'])('a command changes only what it is told to in %s', (name) => {
    for (const b of boards)
      for (const layout of [true, false]) {
        const before = fileText(b, name, { layout }),
          complaints: string[] = [];
        let text = before;
        const world = { read: () => text, write: (_: string, t: string) => void (text = t), print() {}, tell() {} };
        const id = b.blocks[0].id;
        run(['set', name, id, 'zz=1'], world, (t) => void complaints.push(t));
        expect(complaints).toEqual([]);
        expect(text).toContain('zz');
        run(['set', name, id, '--drop', 'zz'], world, (t) => void complaints.push(t));
        expect(text, b.name).toBe(before);
      }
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
