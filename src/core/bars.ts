// The drawn timeline: when each block starts and ends, and where that lies on a line of time. No interface in here.
import { low } from './words';
import { whenOf, type When } from './dates';
import { BORN, DIED } from './looks';
import { dateFields } from './timeline';
import { shownFields } from './totals';
import type { Block, Content } from './types';

const START = /^(start|starts|started|begin|begins|began|from|since|opened|founded|built|début|debut|depuis|fondée?)$/i,
  END = /^(end|ends|ended|to|until|till|finish|finished|closed|destroyed|fin|jusque|jusqu['’]à)$/i;

export interface Bar {
  key: string;
  b: Block;
  /** The board it is on, where that is worth saying. */
  board?: string;
  /** Both the same for a single point in time. */
  from: number;
  to: number;
  /** Which side goes on, for all anyone wrote. */
  open?: 'from' | 'to';
  /** Someone's life, which does not go on for ever. */
  life: boolean;
  /** When it is, in words. */
  said: string;
}
const short = (text: string, w: When) =>
  w.year === undefined || w.month === undefined ? text : w.year > 0 ? String(w.year) : `${1 - w.year} BC`;
/** "1914-1918", "3 May to 9 May" */
function span(text: string): [string, string] | null {
  const m = text.match(/^(.+?)(?:\s*[–—]\s*|\s+(?:-|to|until|au|à)\s+)(.+)$/i) ?? text.match(/^(\d{3,4})-(\d{3,4})$/);
  return m && [m[1].trim(), m[2].trim()];
}
/** Every scale found, the most used first, with its bars. Dates cannot be drawn beside times of day or "Day 12". */
export function barsOf(boards: { board: Content & { id?: string }; blocks: Block[]; name?: string }[]) {
  const scales = new Map<string, Bar[]>(),
    without: Block[] = [];
  for (const { board, blocks, name } of boards) {
    const dated = dateFields(board.blocks).map(low);
    for (const b of blocks) {
      const fields = shownFields(board, b).filter((f) => f.value),
        by = (is: RegExp) => fields.find((f) => is.test(f.name.trim()) && whenOf(f.value)),
        born = by(BORN),
        died = by(DIED),
        life = !!(born || died),
        first = born ?? (life ? undefined : by(START)),
        last = died ?? (life ? undefined : by(END));
      let [a, z] = [first?.value, last?.value],
        open: Bar['open'];
      if (!a && !z) {
        // no start or end, so one field with a point in time, or both ends of a stretch
        for (const f of [...fields].sort((x, y) => rank(dated, x.name) - rank(dated, y.name))) {
          const both = whenOf(f.value) ? null : span(f.value);
          if (both && whenOf(both[0]) && whenOf(both[1])) [a, z] = both;
          else if (dated.includes(low(f.name)) && whenOf(f.value)) a = z = f.value;
          else continue;
          break;
        }
      } else if (!z) open = 'to';
      else if (!a) open = 'from';
      const [from, to] = [a ?? z, z ?? a].map((t) => (t ? whenOf(t) : null));
      if (!from || !to || from.scale !== to.scale) {
        without.push(b);
        continue;
      }
      const wide = from.scale === 'date' && Math.abs(to.at - from.at) > 7e10, // over two years, only years matter
        [s, e] = [a && (wide || open ? short(a, from) : a), z && (wide || open ? short(z, to) : z)],
        bar: Bar = {
          key: (board.id ?? '') + '/' + b.id,
          b,
          ...(name ? { board: name } : {}),
          from: Math.min(from.at, to.at),
          to: Math.max(from.at, to.at),
          ...(open ? { open } : {}),
          life,
          said: open ? `${s ?? ''} – ${e ?? ''}`.trim() : a === z ? a! : `${s} – ${e}`,
        };
      const list = scales.get(from.scale);
      if (list) list.push(bar);
      else scales.set(from.scale, [bar]);
    }
  }
  return { scales: [...scales].sort((x, y) => y[1].length - x[1].length), without };
}
const rank = (dated: string[], name: string) => {
  const i = dated.indexOf(low(name));
  return i < 0 ? 1e3 : i;
};

export interface Band {
  kind: string;
  bars: Bar[];
}
/** One band for each kind, in the order they first appear in time. Blocks without a kind come last. */
export function bandsOf(bars: Bar[]): Band[] {
  const by = new Map<string, Band>();
  for (const bar of [...bars].sort((a, b) => a.from - b.from || a.to - b.to)) {
    const key = low(bar.b.kind.trim()),
      band = by.get(key);
    if (band) band.bars.push(bar);
    else by.set(key, { kind: bar.b.kind.trim(), bars: [bar] });
  }
  return [...by.values()].sort((a, b) => +!a.kind - +!b.kind);
}
/** The first row for each stretch on which nothing is in its way. */
export function pack(stretches: [from: number, to: number][], gap = 8): number[] {
  const ends: number[] = [],
    rows: number[] = [];
  for (const i of stretches.map((_, k) => k).sort((a, b) => stretches[a][0] - stretches[b][0])) {
    const [from, to] = stretches[i];
    let r = ends.findIndex((e) => e + gap <= from);
    if (r < 0) r = ends.length;
    ends[r] = to;
    rows[i] = r;
  }
  return rows;
}

export interface Tick {
  at: number;
  text: string;
}
const DAY = 864e5,
  YEAR = 365.2425 * DAY,
  MOST = 200,
  FAR = 8.6e15,
  utc = (y: number, m = 0, d = 1) => new Date(0).setUTCFullYear(y, m, d),
  yearText = (y: number) => (y > 0 ? String(y) : `${1 - y} BC`),
  rounded = (n: number) => {
    const p = 10 ** Math.floor(Math.log10(n));
    return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= n * 0.9999)!;
  };
let months: Intl.DateTimeFormat | undefined;
/** Marks between two points, at least `room` pixels apart when one unit of time is `k` pixels wide. */
export function ticks(scale: string, from: number, to: number, k: number, room = 74): Tick[] {
  const least = room / k,
    out: Tick[] = [];
  if (scale !== 'date') {
    const step =
      scale === 'time'
        ? ([1, 5, 15, 30, 60, 120, 180, 360, 720].find((s) => s >= least) ?? 1440)
        : rounded(Math.max(1, least));
    for (let at = Math.ceil(from / step) * step; at <= to && out.length < MOST; at += step)
      if (scale !== 'time') out.push({ at, text: `${scale[0].toUpperCase()}${scale.slice(1)} ${at}` });
      else if (at >= 0 && at <= 1440)
        out.push({ at, text: `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}` });
    return out;
  }
  // nothing outside these is a date to a browser, and comparing with one would never end
  from = Math.max(from, -FAR);
  to = Math.min(to, FAR);
  if (!(from < to)) return out;
  months ??= new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });
  if (least > 6.1 * 30 * DAY) {
    const step = rounded(Math.max(1, least / YEAR)),
      first = Math.floor((new Date(from).getUTCFullYear() - 1) / step);
    // there is no year 0: 1 BC is followed by 1
    for (let n = first; n < first + MOST; n++) {
      const y = n > 0 ? n * step : n < 0 ? 1 + n * step : step > 1 ? 1 : null;
      if (y === null) continue;
      const at = utc(y);
      if (!(at <= to)) break;
      if (at >= from) out.push({ at, text: yearText(y) });
    }
    return out;
  }
  const start = new Date(from),
    step = [1, 3, 6].find((m) => m * 30 * DAY >= least) ?? 6,
    days = least <= 1.01 * DAY ? 1 : least <= 2 * DAY ? 2 : least <= 7 * DAY ? 7 : 0;
  for (let i = Math.floor(start.getUTCMonth() / step) * step; out.length < MOST; i += step) {
    const [y, m] = [start.getUTCFullYear() + Math.floor(i / 12), i % 12],
      at = utc(y, m);
    if (!(at <= to)) break;
    if (at >= from) out.push({ at, text: m ? months.format(at) : yearText(y) });
    if (days)
      for (let d = 1 + days; d <= { 0: 0, 1: 31, 2: 29, 7: 22 }[days]; d += days) {
        const day = utc(y, m, d);
        if (new Date(day).getUTCMonth() !== m) break;
        if (day >= from && day <= to) out.push({ at: day, text: `${d} ${months.format(day)}` });
      }
  }
  return out;
}
/** Until when something that goes on is drawn: today, unless nobody lives that long. Null leaves it to fade out. */
export function goesOn(bar: Bar, scale: string, now = Date.now()) {
  if (scale !== 'date' || bar.open !== 'to' || bar.from >= now) return null;
  return bar.life && now - bar.from > 110 * YEAR ? null : now;
}
