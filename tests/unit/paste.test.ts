import { dump, remove } from '../../src/core/storage';
import { beforeEach, expect, test } from 'vitest';
import { clean } from '../../src/core/clean';
import { toBlocksCSV } from '../../src/core/csv';
import { linesToBlocks, readAnything, shiftLine, type Line } from '../../src/core/paste';
import { addParts } from '../../src/core/quickadd';
import * as store from '../../src/core/store';

beforeEach(() => {
  for (const { id } of dump('')) remove(id);
  store.create({ name: 'Here', blocks: [{ id: 'b1', title: 'Old', x: 0, y: 0 }] }, 'here');
});
const show = (lines: Line[]) =>
  lines.map(
    (l) =>
      '  '.repeat(l.depth) +
      (l.as === 'note' ? '> ' : '') +
      l.text +
      (l.kind && ` (${l.kind})`) +
      l.fields.map((f) => ` {${f.name}=${f.value}}`).join('') +
      (l.note && ` "${l.note}"`),
  );

test('messy lists: any bullet, numbers, tabs and check boxes', () => {
  expect(show(readAnything('• **Food**\n\t◦ Bread\n\t◦ Milk\n1) Tools\n    a. Saw\n- [x] Paint\n- [ ] Glue'))).toEqual([
    'Food',
    '  Bread',
    '  Milk',
    'Tools',
    '  Saw',
    'Paint {status=done}',
    'Glue {status=to do}',
  ]);
});
test('meeting notes: headings, owners and sentences', () => {
  const text = `# Kick-off\n\nAttendees:\nSam\nAlex\n\nActions:\n- Book the hall\n  Owner: Sam\n  Due: 5 May\n- Send invitations\nWe agreed that the hall must have room for at least eighty people, and a kitchen.\n---\nNext steps:\n* Budget`;
  expect(show(readAnything(text))).toEqual([
    'Kick-off',
    '  Attendees',
    '    Sam',
    '    Alex',
    '  Actions',
    '    Book the hall {Owner=Sam} {Due=5 May}',
    '    Send invitations',
    '      > We agreed that the hall must have room for at least eighty people, and a kitchen.',
    '  Next steps',
    '    Budget',
  ]);
});
test('tables from a spreadsheet, Markdown, or CSV', () => {
  const want = ['Hall (room) {size=4x5} "Cold, dark"', 'Attic {size=9}'];
  expect(show(readAnything('Name\tType\tsize\tNotes\nHall\troom\t4x5\tCold, dark\nAttic\t\t9\t'))).toEqual(want);
  expect(
    show(
      readAnything(
        '| Name | Type | size | Notes |\n|---|:-:|---|---|\n| Hall | room | 4x5 | Cold, dark |\n| Attic | | 9 | |',
      ),
    ),
  ).toEqual(want);
  expect(show(readAnything('Name,Type,size,Notes\r\nHall,room,4x5,"Cold, dark"\r\nAttic,,9,'))).toEqual(want);
  expect(show(readAnything('3\t4\n5\t6'))).toEqual(['3 {column 2=4}', '5 {column 2=6}']);
});
test('sentences with commas are no table, and a lone paragraph becomes a block with a note', () => {
  expect(show(readAnything('Buy bread, milk\nCall Sam, then Alex'))).toEqual([
    'Buy bread, milk',
    'Call Sam, then Alex',
  ]);
  expect(show(readAnything('The mill burned down. Nobody saw it happen, or so they say.'))).toEqual([
    'The mill burned down "The mill burned down. Nobody saw it happen, or so they say."',
  ]);
  expect(readAnything(' \n\n')).toEqual([]);
});
test('a table this app exported keeps its nesting', () => {
  const b = clean({
    blocks: [
      { id: 'k', title: 'Cup', parent: 'h' },
      { id: 'h', title: 'House', kind: 'place' },
    ],
  });
  expect(show(readAnything(toBlocksCSV(b)))).toEqual(['House (place)', '  Cup']);
});
test('levels move with what is under them, and the rest is added with free ids', () => {
  let lines = readAnything('- A\n- B\n  - C\n- D');
  lines = shiftLine(lines, 1, 1);
  expect(show(lines)).toEqual(['A', '  B', '    C', 'D']);
  expect(show(shiftLine(lines, 1, 1))).toEqual(show(lines)); // no deeper than its parent allows
  lines[3] = { ...lines[3], as: 'note' };
  lines[1] = { ...lines[1], on: false };
  const got = addParts(linesToBlocks(lines), { root: null, into: null, centre: { x: 0, y: 0 } });
  expect(got.count).toBe(2);
  const [, a, c] = store.S.board.blocks;
  expect([a.title, c.title, c.parent === a.id, c.note]).toEqual(['A', 'C', true, 'D']);
  expect(new Set(store.S.board.blocks.map((b) => b.id)).size).toBe(3);
  expect(store.S.board.blocks.every((b) => Number.isFinite(b.x))).toBe(true);
});
