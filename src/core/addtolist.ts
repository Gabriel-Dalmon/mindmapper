// Adding a block from a live list: it gets what the list asks for, so it is on the list at once.
import { blank, find, listed, low, must, newId, randomColor, rootOf, type LiveList } from '@mindmapper/format';
import { freeSpot, GAP, layout, reflow } from '@mindmapper/layout';
import { giveKind } from './projects';
import { change, S } from './store';

/** The fields a new entry starts with. Of a condition that takes either of two values it gets the first. */
export function startsWith({ where = [], group }: LiveList, inGroup = '') {
  const fields = new Map<string, { name: string; value: string }>();
  for (const { field, value = '', not } of where)
    if (!not && !fields.get(low(field))?.value) fields.set(low(field), { name: field, value });
  if (group && inGroup) fields.set(low(group), { name: group, value: inGroup });
  return [...fields.values()];
}
/** Returns its id, and whether the list takes it: a rule may ask for a value nobody has given yet. */
export function addToList(id: string, title: string, inGroup?: string) {
  const fresh = newId(S.board);
  change((b) => {
    const at = must(b, id),
      { list = {} } = at,
      parent = list.from === 'inside' ? id : list.from === 'around' ? at.parent : rootOf(b, id),
      near = listed(b, at)
        .filter((x) => x.board === b && x.b.parent === parent)
        .at(-1)?.b;
    const it = blank(fresh, { title, kind: list.kind ?? '', color: randomColor(b.blocks), parent });
    b.blocks.push(it);
    if (it.kind) giveKind(b, it);
    for (const f of startsWith(list, inGroup)) {
      const has = it.fields.find((x) => low(x.name) === low(f.name));
      if (has) has.value = f.value;
      else it.fields.push(f);
    }
    const map = layout(b, rootOf(b, fresh)),
      { w, h } = map.get(fresh)!,
      // under the last one, or beside the list where both stand in the same place
      by = near ?? (at.parent === parent ? at : undefined),
      size = by && layout(b).get(by.id)!;
    let [x, y] = [0, 0];
    if (by && size) [x, y] = near ? [by.x, by.y + size.h + GAP] : [by.x + size.w + 2 * GAP, by.y];
    Object.assign(it, freeSpot({ ...b, blocks: b.blocks.filter((k) => k !== it) }, parent, w, h, x, y));
    if (list.from === 'inside' && !at.graph) at.open = true;
    reflow(b, fresh);
  });
  return { id: fresh, taken: listed(S.board, find(S.board, id)!).some((x) => x.board === S.board && x.b.id === fresh) };
}
