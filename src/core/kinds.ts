// What a kind starts with: field names in order, and optionally a colour. Patterns are part of the board.
import { fieldName } from './formats';
import { isColor } from './layout';
import { isLook, kindKey as key } from './looks';
import type { Block, Content, KindPattern } from './types';

type Patterned = Pick<Content, 'kinds'>;
const nameOf = (kind: unknown) =>
  (typeof kind === 'string' ? kind : '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim();

/** Unknown data in, patterns out. The first of two for the same kind wins. */
export function cleanKinds(list: unknown): KindPattern[] {
  const out: KindPattern[] = [];
  for (const k of Array.isArray(list) ? list : []) {
    const name = nameOf(k?.name),
      fields = new Map<string, string>(),
      color = String(k?.color).toLowerCase();
    if (!name || patternOf({ kinds: out }, name)) continue;
    for (const f of Array.isArray(k.fields) ? k.fields : []) {
      const n = typeof f === 'string' ? fieldName(f) : '';
      if (n && !fields.has(n.toLowerCase())) fields.set(n.toLowerCase(), n);
    }
    const p: KindPattern = { name, fields: [...fields.values()] };
    if (isColor(color)) p.color = color;
    if (isLook(k.look)) p.look = k.look;
    if (p.fields.length || p.color || p.look) out.push(p);
  }
  return out;
}
export const patternOf = (board: Patterned, kind: string) =>
  key(kind) ? board.kinds?.find((p) => key(p.name) === key(kind)) : undefined;
export const patternFrom = (b: Block): KindPattern => ({
  name: nameOf(b.kind),
  fields: b.fields.map((f) => f.name),
  ...(b.color === 'plain' ? {} : { color: b.color }),
});
/** Whether `p` already says all that `q` does. A colour left out says nothing. */
export const covers = (p: KindPattern, q: KindPattern) =>
  p.fields.map(key).join('\n') === q.fields.map(key).join('\n') &&
  (!q.color || q.color === p.color) &&
  (!q.look || q.look === p.look);

/* These edit the board they are given, so call them inside change(). */
export function setPattern(board: Patterned, p: KindPattern) {
  const old = patternOf(board, p.name);
  board.kinds = old ? board.kinds!.map((k) => (k === old ? p : k)) : [...(board.kinds ?? []), p];
}
export function dropPattern(board: Patterned, kind: string) {
  const left = board.kinds?.filter((k) => key(k.name) !== key(kind));
  if (left?.length) board.kinds = left;
  else delete board.kinds;
}
/** Changes how a kind looks, and nothing else about it. Undefined takes that back. */
export function setKindLook(board: Patterned, kind: string, look: KindPattern['look']) {
  const { look: _, ...p } = patternOf(board, kind) ?? { name: nameOf(kind), fields: [] };
  if (look) setPattern(board, { ...p, look });
  else if (p.fields.length || p.color) setPattern(board, p);
  else dropPattern(board, kind);
}
/** Brings along the patterns of `from` for kinds that `board` has none for. */
export function bringPatterns(board: Patterned, from: Patterned) {
  for (const p of from.kinds ?? []) if (!patternOf(board, p.name)) setPattern(board, p);
}
/** Gives a block what its kind starts with. One that has fields is left as it is. */
export function followKind(board: Patterned, b: Block) {
  const p = patternOf(board, b.kind);
  if (!p || b.fields.length) return;
  b.fields = p.fields.map((name) => ({ name, value: '' }));
  if (p.color) b.color = p.color;
}

/* One line of Markdown for each: "Fields of character: age, role {lilac}". A backslash keeps a sign that is part of a name. */
const LINE = /^fields of ((?:\\.|[^:\\])+):(.*)$/i,
  plain = (s: string) => s.replace(/\\(.)/g, '$1').trim();
export const writePattern = (p: KindPattern, color: boolean) =>
  `Fields of ${p.name.replace(/[\\:]/g, '\\$&')}: ${p.fields.map((f) => f.replace(/[\\,{[]/g, '\\$&')).join(', ')}` +
  (color && p.color ? ` {${p.color}}` : '') +
  (color && p.look ? ` [${p.look}]` : '');
export function readPattern(line: string): KindPattern | null {
  const m = line.match(LINE);
  if (!m) return null;
  const [, list, color, look] = m[2].match(/^(.*?)(?:\s\{(#?\w+)\})?(?:\s\[(\w+)\])?\s*$/)!;
  return {
    name: plain(m[1]),
    fields: (list.match(/(?:\\.|[^,\\])+/g) ?? []).map(plain),
    color,
    look: isLook(look) ? look : undefined,
  };
}
