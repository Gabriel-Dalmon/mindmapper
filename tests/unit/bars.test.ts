import { describe, expect, test } from 'vitest';
import { bandsOf, barsOf, goesOn, pack, ticks } from '../../src/core/bars';
import { clean } from '../../src/core/formats';
import type { Loose } from '../../src/core/types';

const board = (list: [title: string, kind: string, fields: Record<string, string>][]) => ({
    ...clean({
      blocks: list
        .map(([title, kind, fields], i): Loose => ({ id: 'b' + i, title, kind, fields }))
        .map((b) => ({
          ...b,
          fields: Object.entries(b.fields as Record<string, string>).map(([name, value]) => ({ name, value })),
        })),
    }),
    id: 'x',
  }),
  read = (list: Parameters<typeof board>[0]) => {
    const b = board(list);
    return barsOf([{ board: b, blocks: b.blocks }]);
  },
  year = (at: number) => new Date(at).getUTCFullYear(),
  days = (y: number, m = 0, d = 1) => new Date(0).setUTCFullYear(y, m, d);

describe('Bars', () => {
  test('come from a start and an end, whatever they are called, or both in one field', () => {
    const { scales, without } = read([
      ['Ada', 'person', { born: '10 Dec 1815', died: '27 Nov 1852', married: '1835' }],
      ['War', 'war', { years: '1914–1918' }],
      ['Trip', '', { when: '3 May 2024 to 9 May 2024' }],
      ['Fair', '', { Start: '2024-06-01', end: '2024-06-03' }],
      ['Inn', 'place', { size: '4' }],
    ]);
    expect(scales).toHaveLength(1);
    expect(scales[0][1].map((b) => [b.b.title, year(b.from), year(b.to), b.said, b.open])).toEqual([
      ['Ada', 1815, 1852, '1815 – 1852', undefined],
      ['War', 1914, 1918, '1914 – 1918', undefined],
      ['Trip', 2024, 2024, '3 May 2024 – 9 May 2024', undefined],
      ['Fair', 2024, 2024, '2024-06-01 – 2024-06-03', undefined],
    ]);
    expect(without.map((b) => b.title)).toEqual(['Inn']);
  });
  test('go on when only one side is known, and are dots for a single date', () => {
    const [[, bars]] = read([
      ['Eve', 'person', { born: '1990', died: '' }],
      ['Old', 'person', { died: '1700' }],
      ['Due', '', { due: '14 May 2026' }],
      ['Mill', '', { founded: '1200' }],
    ]).scales;
    expect(bars.map((b) => [b.open, b.said])).toEqual([
      ['to', '1990 –'],
      ['from', '– 1700'],
      [undefined, '14 May 2026'],
      ['to', '1200 –'],
    ]);
    const now = days(2026);
    expect(bars.map((b) => goesOn(b, 'date', now))).toEqual([now, null, null, now]);
    expect(goesOn({ ...bars[0], from: days(1700) }, 'date', now)).toBeNull(); // nobody lives that long
  });
  test('of other ways to count time stay apart', () => {
    const { scales } = read([
      ['A', '', { when: 'Day 3' }],
      ['B', '', { when: 'Day 12' }],
      ['C', '', { when: '14:30' }],
      ['D', '', { start: 'Day 2', end: '15:00' }],
    ]);
    expect(scales.map(([k, b]) => [k, b.length])).toEqual([
      ['day', 2],
      ['time', 1],
    ]);
  });
  test('are put in bands by kind, whatever its capitals, those without one last', () => {
    const [[, bars]] = read([
      ['x', '', { when: '1000' }],
      ['b', 'Person', { when: '1500' }],
      ['w', 'war', { when: '1400' }],
      ['a', 'person', { when: '1300' }],
    ]).scales;
    expect(bandsOf(bars).map((b) => [b.kind, b.bars.map((x) => x.b.title).join('')])).toEqual([
      ['person', 'ab'],
      ['war', 'w'],
      ['', 'x'],
    ]);
  });
  test('never touch in their row', () => {
    expect(
      pack(
        [
          [0, 50],
          [40, 90],
          [60, 70],
          [100, 120],
          [55, 58],
        ],
        8,
      ),
    ).toEqual([0, 1, 0, 0, 2]);
  });
});

describe('Marks', () => {
  const YEAR = 365.2425 * 864e5,
    text = (from: number, to: number, k: number, scale = 'date') => ticks(scale, from, to, k).map((t) => t.text);
  test('are whole years, also before year 1', () => {
    expect(text(days(1801), days(1905), 4 / YEAR)).toEqual(['1820', '1840', '1860', '1880', '1900']);
    expect(text(days(-250), days(210), 0.8 / YEAR)).toEqual(['200 BC', '100 BC', '1', '100', '200']);
    expect(text(days(-1), days(3), 80 / YEAR)).toEqual(['2 BC', '1 BC', '1', '2', '3']);
  });
  test('are months and days when close, and never too many', () => {
    expect(text(days(2023, 10, 2), days(2024, 2, 2), 80 / (30 * 864e5))).toEqual(['Dec', '2024', 'Feb', 'Mar']);
    expect(text(days(2024, 1, 27), days(2024, 2, 2), 80 / 864e5)).toEqual([
      '27 Feb',
      '28 Feb',
      '29 Feb',
      'Mar',
      '2 Mar',
    ]);
    expect(text(days(2024, 4, 2), days(2024, 4, 9), 40 / 864e5)).toEqual(['3 May', '5 May', '7 May', '9 May']);
    expect(ticks('date', -1e20, 1e20, 1e-13).length).toBeLessThan(200); // further than a browser knows dates
    for (const k of [1e-14, 1e-12, 1e-10, 1e-9, 1e-8, 1e-6]) {
      const got = ticks('date', days(2000), days(2000) + 400 / k, k);
      expect(got.length).toBeLessThan(8);
      for (let i = 1; i < got.length; i++) expect((got[i].at - got[i - 1].at) * k).toBeGreaterThan(60);
    }
  });
  test('count other things their own way', () => {
    expect(text(530, 740, 1, 'time')).toEqual(['10:00', '12:00']);
    expect(text(0, 30, 10, 'day')).toEqual(['Day 0', 'Day 10', 'Day 20', 'Day 30']);
  });
});
