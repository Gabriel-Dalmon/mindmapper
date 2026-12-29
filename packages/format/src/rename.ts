// Giving a kind, a field or a link label another name wherever it is used. One that is taken already merges the two.
import { fieldName, low } from './words.ts';
import { dropPattern, dropStyle, patternOf, setPattern, styleOf } from './kinds.ts';
import { kindKey } from './looks.ts';
import type { Board, Content, Field, Theme } from './types.ts';

export type Named = 'kind' | 'field' | 'label';
type Names = Pick<Content, 'blocks' | 'links'>;
/** What may be typed becomes a name that can be kept. */
export const nameAs = (what: Named, text: string) =>
  what === 'field' ? fieldName(text) : (what === 'kind' ? text.replace(/[()]/g, '') : text).replace(/\s+/g, ' ').trim();
const same = (what: Named, a: string, b: string) => (what === 'field' ? low(a) === low(b) : kindKey(a) === kindKey(b));
/** How many blocks or links use a name. */
export function uses(boards: Names[], what: Named, name: string) {
  let n = 0;
  for (const b of boards)
    if (what === 'label') n += b.links.filter((l) => same(what, l.label, name)).length;
    else if (what === 'kind') n += b.blocks.filter((k) => same(what, k.kind, name)).length;
    else n += b.blocks.filter((k) => k.fields.some((f) => same(what, f.name, name))).length;
  return n;
}
/** One field in place of two of the same name. Neither value is lost. */
function join(fields: Field[], from: string, to: string): Field[] {
  const old = fields.find((f) => low(f.name) === low(from));
  if (!old) return fields;
  const there = fields.find((f) => f !== old && low(f.name) === low(to));
  if (!there) return fields.map((f) => (f === old ? { ...f, name: to } : f));
  const values = [there.value, old.value].filter((v, i, all) => v.trim() && all.indexOf(v) === i);
  return fields.flatMap((f) => (f === old ? [] : f === there ? [{ name: to, value: values.join(', ') }] : [f]));
}
/** The same in a theme: what is said of the name already there stays. */
export function renameInTheme(t: Theme, what: Named, from: string, to: string) {
  if (what === 'field') {
    for (const p of t.kinds ?? [])
      if (p.fields.some((f) => same(what, f, from)))
        setPattern(t, {
          ...p,
          fields: join(
            p.fields.map((name) => ({ name, value: '' })),
            from,
            to,
          ).map((f) => f.name),
        });
  } else if (what === 'kind') {
    const p = patternOf(t, from);
    if (!p) return;
    if (same(what, from, to)) t.kinds = t.kinds!.map((k) => (k === p ? { ...p, name: to } : k));
    else if (patternOf(t, to)) dropPattern(t, from);
    else t.kinds = t.kinds!.map((k) => (k === p ? { ...p, name: to } : k));
  } else {
    const s = styleOf(t, from);
    if (!s) return;
    if (!same(what, from, to) && styleOf(t, to)) dropStyle(t, from);
    else t.linkStyles = t.linkStyles!.map((x) => (x === s ? { ...s, name: to } : x));
  }
}
/** Edits the board it is given. */
export function renameOn(b: Board, what: Named, from: string, to: string) {
  if (what === 'label') for (const l of b.links) if (same(what, l.label, from)) l.label = to;
  for (const { list } of b.blocks) {
    if (!list) continue;
    if (what === 'kind' && list.kind && same(what, list.kind, from)) list.kind = to;
    if (what === 'field' && list.group && same(what, list.group, from)) list.group = to;
    if (what === 'field') for (const c of list.where ?? []) if (same(what, c.field, from)) c.field = to;
    if (what === 'field' && list.show && same(what, list.show, from)) list.show = to;
  }
  if (what === 'kind') for (const k of b.blocks) if (same(what, k.kind, from)) k.kind = to;
  if (what === 'field') for (const k of b.blocks) k.fields = join(k.fields, from, to);
  renameInTheme(b, what, from, to);
}
