// Choosing several blocks, by drawing a box or by taps, and what is done with all of them. What can also be done with one
// block is in edits.ts.
import { low } from '../core/words';
import { cleanFields } from '../core/clean';
import { must } from '../core/tree';
import { randomColor } from '../core/palette';
import { fitIn, reflowAll } from '../core/spacing';
import { giveKind } from '../core/projects';
import { align, boxOf, caughtBy, groupAll, insideOf, spaceOut, tidySome, topsOf, type Side } from '../core/several';
import { change, newId, S } from '../core/store';
import type { Block, Board, Box, Field, RectMap } from '../core/types';
import { reveal } from '../map/camera';
import { scene } from '../map/scene';
import { copyBlocks, moveInto, removeBlocks } from './edits';
import { blank } from '../core/blank';
import { editBlock, select, start } from './moving';
import { plural, undoToast } from './messages';
import { doing, ui } from './ui';

const now = ui.getState,
  set = ui.setState;
/** The chosen blocks; none when nothing is being chosen. */
const picked = (): ReadonlySet<string> => doing('pick')?.ids ?? new Set();
export const startPicking = (ids: string[] = []) => start({ name: 'pick', ids: new Set(ids) });
export const stopPicking = () => set({ task: null, ...(now().panel?.name === 'several' ? { panel: null } : {}) });
const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));
export function pick(ids: Set<string>) {
  if (doing('pick') && !same(picked(), ids)) set({ task: { name: 'pick', ids } });
}
export function togglePick(id: string) {
  const next = new Set(picked());
  if (!next.delete(id)) next.add(id);
  pick(next);
}
/** What the box takes in, on top of what was chosen before. */
export const pickIn = (area: Box, before: Set<string>) => pick(new Set([...before, ...caughtBy(scene(), area)]));
export const pickAll = () => startPicking([...scene()].filter(([, r]) => r.visible && !r.depth).map(([id]) => id));
/** The chosen blocks, without those inside others that are chosen too. */
export const tops = () => topsOf(S.board, picked());
/** Whether a block is one of the chosen, or inside one. */
export const isPicked = (id: string) => insideOf(S.board, tops()).has(id);

export function duplicatePicked() {
  if (!picked().size) return;
  const fresh = copyBlocks(tops());
  pick(new Set(fresh)); // the copies are what is moved next
  const at = boxOf(scene(), fresh);
  if (at) reveal(at);
  undoToast(`${plural(fresh.length, 'block')} duplicated`);
}
export function deletePicked() {
  if (picked().size) removeBlocks(tops());
}
export const movePicked = (parent: string | null) => moveInto(tops(), parent);
/** In a new block, which wants a name next. */
export function groupPicked() {
  const id = newId(S.board),
    ids = tops();
  change((b) => groupAll(b, scene(), ids, blank(id, { color: randomColor(b.blocks), parent: now().root })));
  select(id);
  editBlock(id, true);
}

/* Where they stand to each other */
function place(fn: (b: Board, map: RectMap, ids: string[]) => void) {
  const ids = tops();
  change((b) => {
    fn(b, scene(), ids);
    fitIn(b, ids);
  });
}
export const alignPicked = (side: Side) => place((b, map, ids) => align(b, map, ids, side));
export const spacePicked = (along: 'x' | 'y') => place((b, map, ids) => spaceOut(b, map, ids, along));
export const tidyPicked = () => place(tidySome);

/* What they say */
/** Changes every chosen block itself, but not what is inside. */
export function eachPicked(fn: (it: Block, b: Board) => void, key = '') {
  const ids = [...picked()];
  change((b) => {
    for (const id of ids) fn(must(b, id), b);
    reflowAll(b, ids);
  }, key);
}
export const setKinds = (kind: string) =>
  eachPicked((it, b) => {
    it.kind = kind;
    giveKind(b, it);
  });
/** Gives all of them a field with the same value. False when the name is not one a field can have. */
export function setField(name: string, value: string) {
  const [f] = cleanFields([{ name, value }]) as (Field | undefined)[];
  if (!f) return false;
  eachPicked((it) => {
    const old = it.fields.find((x) => low(x.name) === low(f.name));
    if (old) old.value = f.value;
    else it.fields.push({ ...f });
  });
  return true;
}
