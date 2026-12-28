// Blocks in order of time, by any field that holds dates.
import { low } from './cells';
import { whenOf, type When } from './dates';
import { shownFields } from './totals';
import type { Block, Content } from './types';

const WORDS = /date|day|when|due|deadline|year|born|start|end|time|session/;
/** Fields that hold points in time, the likeliest first. */
export function dateFields(blocks: Block[]) {
  const n = new Map<string, { name: string; dates: number; all: number }>();
  for (const b of blocks)
    for (const f of b.fields) {
      if (!f.value) continue;
      const it = n.get(low(f.name)) ?? { name: f.name, dates: 0, all: 0 };
      it.all++;
      if (whenOf(f.value)) it.dates++;
      n.set(low(f.name), it);
    }
  const said = (x: { name: string }) => +WORDS.test(low(x.name));
  return [...n.values()]
    .filter((x) => x.dates * 2 > x.all)
    .sort((a, b) => said(b) - said(a) || b.dates - a.dates)
    .map((x) => x.name);
}
export interface Moment {
  b: Block;
  text: string;
  when: When;
}
export interface Span {
  title: string;
  rows: Moment[];
}
/** Blocks in order of a field, under headings: years, or the months of a single year. */
export function timeline(board: Pick<Content, 'blocks'>, blocks: Block[], field: string) {
  const rows: Moment[] = [],
    without: Block[] = [];
  for (const b of blocks) {
    const text = shownFields(board, b).find((f) => low(f.name) === low(field))?.value ?? '',
      when = whenOf(text);
    if (when) rows.push({ b, text, when });
    else without.push(b);
  }
  const rank = (w: When) => (w.scale === 'date' ? 0 : 1);
  rows.sort((a, b) => rank(a.when) - rank(b.when) || a.when.scale.localeCompare(b.when.scale) || a.when.at - b.when.at);
  const dates = rows.filter((r) => r.when.year !== undefined),
    years = new Set(dates.map((r) => r.when.year)).size,
    plain = dates.every((r) => r.when.month === undefined), // the rows say the year themselves
    month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const titleOf = ({ year, month: m, at }: When) => {
    if (year === undefined || plain) return '';
    if (years > 1 || m === undefined) return year > 0 ? String(year) : `${1 - year} BC`;
    return month.format(at);
  };
  const spans: Span[] = [];
  for (const r of rows) {
    const title = titleOf(r.when);
    if (spans.at(-1)?.title === title) spans.at(-1)!.rows.push(r);
    else spans.push({ title, rows: [r] });
  }
  // the first one still to come, when today falls between the first and the last
  const now = Date.now(),
    next = dates[0]?.when.at <= now ? dates.find((r) => r.when.at > now) : undefined;
  return { spans, without, next };
}
