// Totals: a field that says "=sum" shows what the same field adds up to in the blocks inside.
import { low } from './words.ts';
import { whenOf } from './dates.ts';
import type { Block, Content, Field } from './types.ts';

type Blocks = Pick<Content, 'blocks'>;
export const SUM = '=sum';
export const isSum = (value: string) => value.toLowerCase() === SUM;

/** The number in "€1,200.50" or "4 h", with what stands around it. Null when there is more to the text than one number. */
export function numberIn(text: string): { n: number; pre: string; post: string } | null {
  const m = text.trim().match(/^([^\d.,+-]*)([+-]?\d(?:[\d.,' \u00a0\u202f]*\d)?)(\D*)$/);
  if (!m) return null;
  let s = m[2].replace(/[' \u00a0\u202f]/g, '');
  const comma = s.lastIndexOf(','),
    dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0)
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); // the last sign is the decimal one
  else if (comma >= 0) s = /^[+-]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (s.split('.').length > 2) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? { n, pre: m[1], post: m[3] } : null;
}
/** Every block in another, however deep. */
export function inside(board: Blocks, id: string) {
  const kids = new Map<string | null, Block[]>(),
    out: Block[] = [];
  for (const b of board.blocks) {
    const g = kids.get(b.parent);
    if (g) g.push(b);
    else kids.set(b.parent, [b]);
  }
  const walk = (p: string) => {
    for (const b of kids.get(p) ?? []) {
      out.push(b);
      walk(b.id);
    }
  };
  walk(id);
  return out;
}
/** Adds up texts. '' when none has a number, null when they do not count the same thing. */
function add(values: string[]) {
  const all = values.map(numberIn).filter((v) => v !== null);
  if (!all.length) return '';
  const unit = (v: (typeof all)[number]) => low(v.pre) + '|' + low(v.post),
    named = all.filter((v) => unit(v) !== '|'), // a bare number counts whatever the others do
    { pre, post } = named[0] ?? all[0];
  if (new Set(named.map(unit)).size > 1) return null;
  return pre + Number(all.reduce((s, v) => s + v.n, 0).toFixed(4)) + post;
}
const valuesIn = (blocks: Block[], name: string) =>
  blocks.flatMap((b) => b.fields.filter((f) => low(f.name) === low(name) && !isSum(f.value)).map((f) => f.value));

/** What a field shows: its value, or its total. */
export const shownValue = (board: Blocks, b: Block, f: Field) =>
  isSum(f.value) ? (add(valuesIn(inside(board, b.id), f.name)) ?? 'mixed units') : f.value;
export const shownFields = (board: Blocks, b: Block): Field[] =>
  b.fields.some((f) => isSum(f.value)) ? b.fields.map((f) => ({ ...f, value: shownValue(board, b, f) })) : b.fields;
/** The total with the rule behind it, for texts that come back: "=sum (1200)". */
export const sumOut = (board: Blocks, b: Block, f: Field) => {
  const v = isSum(f.value) && shownValue(board, b, f).replace(/[()]/g, '');
  return v ? `${SUM} (${v})` : f.value;
};
export const sumIn = (value: string) => (/^=sum(?: \([^()]*\))?$/i.test(value) ? SUM : value);

/** Fields that at least two blocks inside have a number for, with their totals. Dates are not for adding up. */
export function totalsIn(board: Blocks, id: string): Field[] {
  const blocks = inside(board, id),
    names = new Map(blocks.flatMap((b) => b.fields.map((f): [string, string] => [low(f.name), f.name])).reverse());
  return [...names.values()].reverse().flatMap((name) => {
    const values = valuesIn(blocks, name).filter((v) => v.trim()),
      n = values.filter(numberIn).length;
    if (n < 2 || n * 2 < values.length || values.every((v) => whenOf(v))) return [];
    const value = add(values);
    return value ? [{ name, value }] : [];
  });
}
