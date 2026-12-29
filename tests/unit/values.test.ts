import { describe, expect, test } from 'vitest';
import { sortRows } from '../../src/core/cells';
import { whenOf } from '../../src/core/dates';
import { dateFields, timeline } from '../../src/core/timeline';
import { clean } from '../../src/core/clean';
import { parse, toMarkdown } from '../../src/core/markdown';
import { toBlocksCSV } from '../../src/core/csv';
import { toJSON } from '../../src/core/json';
import { layout } from '../../src/core/layout';
import { prepare } from '../../src/core/store';
import { tinted, tones } from '../../src/core/tint';
import { numberIn, shownFields, totalsIn } from '../../src/core/totals';

const f = (o: Record<string, string>) => Object.entries(o).map(([name, value]) => ({ name, value }));
describe('Totals', () => {
  const board = () =>
    prepare(
      clean({
        blocks: [
          { id: 'trip', title: 'Trip', fields: f({ Cost: '=sum', nights: '=SUM (9)' }) },
          { id: 'rome', title: 'Rome', parent: 'trip', fields: f({ cost: '=sum', nights: '3' }) },
          { id: 'hotel', title: 'Hotel', parent: 'rome', fields: f({ cost: '€1,200.50', born: '1941' }) },
          { id: 'food', title: 'Food', parent: 'rome', fields: f({ cost: '99.5', born: '1950', due: '5 May' }) },
          { id: 'train', title: 'Train', parent: 'trip', fields: f({ cost: 'not yet', nights: '2', due: '14 May' }) },
        ],
      }),
    );
  test('read numbers with units and separators, and nothing else', () => {
    const n = (t: string) => numberIn(t)?.n;
    expect(['1,200', '1.5', '1,5', '1.200,50', '1 200 km', '-3', '€ 40', "1'000"].map(n)).toEqual([
      1200, 1.5, 1.5, 1200.5, 1200, -3, 40, 1000,
    ]);
    expect(['4x5 m', '2026-05-14', 'many', '', '1-2'].map(n)).toEqual(Array(5).fill(undefined));
  });
  test('add up everything inside, once', () => {
    const b = board();
    expect(shownFields(b, b.blocks[0]).map((x) => x.value)).toEqual(['€1300', '5']);
    expect(shownFields(b, b.blocks[1])[0].value).toBe('€1300');
    expect(layout(b).get('trip')!.rows.join()).toContain('€1300');
    b.blocks[3].fields[0].value = '3 h';
    expect(shownFields(b, b.blocks[0])[0].value).toBe('mixed units');
  });
  test('are offered for numbers, not for years or dates', () => {
    expect(totalsIn(board(), 'trip')).toEqual([
      { name: 'cost', value: '€1300' },
      { name: 'nights', value: '5' },
    ]);
  });
  test('come back from every text as the rule, with the number for whoever reads it', () => {
    const b = board();
    expect(toMarkdown(b)).toContain('Cost: =sum (€1300)');
    for (const text of [toMarkdown(b), toJSON(b)])
      expect(parse(text).blocks[0].fields).toEqual(f({ Cost: '=sum', nights: '=sum' }));
    expect(toBlocksCSV(b).split('\r\n')[1]).toContain('€1300');
  });
});
describe('Dates', () => {
  const day = (t: string) => {
    const w = whenOf(t, 2026);
    return w && (w.scale === 'date' ? new Date(w.at).toISOString().slice(0, 10) : `${w.scale} ${w.at}`);
  };
  test('are read as people write them', () => {
    expect(
      [
        '2026-05-14',
        '14 May',
        'May 5th, 2026',
        '14 may 2025',
        'May 2026',
        'Sept. 2024',
        '1941',
        '31/12/2025',
        'Day 12',
        '14:30',
      ].map(day),
    ).toEqual([
      '2026-05-14',
      '2026-05-14',
      '2026-05-05',
      '2025-05-14',
      '2026-05-01',
      '2024-09-01',
      '1941-01-01',
      '2025-12-31',
      'day 12',
      'time 870',
    ]);
    expect(whenOf('300 BC')!.at).toBeLessThan(whenOf('200 bc')!.at);
    expect(['', 'soon', '31 June', '42', '4x5 m', 'may', 'Sam 5 May 6'].map(day)).toEqual(Array(7).fill(null));
  });
  test('put blocks in order, under years or months', () => {
    const b = clean({
      blocks: ['3 Jun 2024', 'later', '14 May 2024', '1 Feb 2024'].map((due, i) => ({
        id: 'b' + i,
        title: due,
        fields: f({ size: '4', due }),
      })),
    });
    expect(dateFields(b.blocks)).toEqual(['due']);
    const got = timeline(b, b.blocks, 'due');
    expect(got.spans.flatMap((s) => s.rows.map((r) => r.text))).toEqual(['1 Feb 2024', '14 May 2024', '3 Jun 2024']);
    expect([got.spans.length, got.without.length]).toEqual([3, 1]);
    b.blocks[0].fields[1].value = '3 Jun 2025';
    expect(timeline(b, b.blocks, 'due').spans.map((s) => s.title)).toEqual(['2024', '2025']);
  });
  test('sort as dates only when all are', () => {
    expect(sortRows(['20 May 2024', '', '3 Jun 2024', '1 Feb 2024'], 1, (x) => x)).toEqual([
      '1 Feb 2024',
      '20 May 2024',
      '3 Jun 2024',
      '',
    ]);
    expect(sortRows(['20', '3 Jun 2024'], 1, (x) => x)).toEqual(['3 Jun 2024', '20']);
  });
});
test('Colouring by a field changes only the drawing, and keeps what did not change', () => {
  const b = clean({
    blocks: [
      { id: 'a', color: 'blue', fields: f({ status: 'done' }) },
      { id: 'b', color: 'blue', fields: f({ Status: 'Done' }) },
      { id: 'c', color: 'blue', fields: f({ status: 'to do' }) },
      { id: 'd', color: 'blue' },
    ],
  });
  expect(tones(b, 'f:status').map((t) => [t.value, t.n])).toEqual([
    ['done', 2],
    ['to do', 1],
  ]);
  const t = tinted(b, 'f:status');
  expect(t.blocks[0].color).toBe(t.blocks[1].color);
  expect(new Set(t.blocks.map((x) => x.color)).size).toBe(3);
  expect(t.blocks[3].color).toBe('plain');
  expect(b.blocks.every((x) => x.color === 'blue')).toBe(true);
  expect(tinted(b, 'f:status').blocks[0]).toBe(t.blocks[0]);
  expect(tinted(b, 'f:nothing')).toBe(b);
});
