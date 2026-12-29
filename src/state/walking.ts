// One block at a time: walking along links, and presenting.
import * as store from '../core/store';
import { get, put } from '../core/storage';
import { change, S } from '../core/store';
import { find } from '../core/tree';
import type { Ref } from '../core/types';
import { readPlan } from '../core/present';
import { centre } from '../map/camera';
import { ui } from './ui';
import { toast } from './messages';
import { addNote } from './inbox';
import { GONE, jump, go, startLink } from './moving';

const set = ui.setState,
  now = ui.getState;

/* Walk mode: one block at a time, moving along its links */
/** `walk` holds every step, for Back. */
export function setWalk(walk: string[]) {
  set({ walk, been: new Set([...now().been, ...walk]) });
  put('blockplan.walk.' + S.board.id, JSON.stringify(walk));
}
export function startWalk(id?: string | null) {
  let old: string[] = [];
  try {
    old = JSON.parse(get('blockplan.walk.' + S.board.id) ?? '[]').filter((x: string) => find(S.board, x));
  } catch {}
  const at = id || old.at(-1) || S.board.links[0]?.from || S.board.blocks[0]?.id;
  if (!at) return toast('Add a block first, then walk through the board');
  set({ task: null, panel: null, toast: null, been: new Set(), over: [], jot: '' });
  setWalk(old.at(-1) === at ? old : [at]);
  put('blockplan.walking', S.board.id);
}
/** Words typed but not added yet still belong to the block being left. */
export function keepJot() {
  const { walk, jot } = now(),
    id = walk?.at(-1),
    text = jot.trim();
  if (!id || !text || !find(S.board, id)) return;
  set({ jot: '' });
  change((b) => addNote(b, id, text));
}
export function walkTo(id: string) {
  keepJot();
  setWalk([...(now().walk ?? []), id].slice(-60));
}
export function walkBack(to: number) {
  keepJot();
  setWalk((now().walk ?? []).slice(0, to + 1));
}
/** Follows a ref while walking: the walk goes on over there. */
export function walkOver({ board, block }: Pick<Ref, 'board' | 'block'>) {
  const { walk, over } = now(),
    from = { board: S.board.id, block: walk!.at(-1)! };
  keepJot();
  set({ walk: null }); // its ids mean nothing on the other board
  if (!store.open(board)) {
    set({ walk });
    return toast(GONE);
  }
  put('blockplan.walking', '');
  startWalk(find(S.board, block)?.id); // an empty board has nowhere to walk, so that ends on its map
  if (now().walk) set({ over: [...over, from] });
}
/** Back, to the board the walk came from if it has only just arrived. */
export function walkReturn() {
  const { walk, over } = now(),
    from = over.at(-1);
  if (walk!.length > 1) return walkBack(walk!.length - 2);
  if (!from) return;
  walkOver(from);
  set({ over: over.slice(0, -1) });
}
export function endWalk(then: 'map' | 'edit' | 'link' = 'map') {
  keepJot();
  const id = now().walk?.at(-1);
  set({ walk: null, over: [] });
  put('blockplan.walking', '');
  if (!id || !find(S.board, id)) return;
  if (then === 'edit') return jump(id);
  go(id);
  centre(id);
  if (then === 'link') startLink([id]);
}

/* Presenting: the chosen blocks one after another */
/** From the first, or from the block `at` when it is among them. */
export function startShow(at?: string) {
  const { order, off } = readPlan(S.board),
    ids = order.filter((id) => !off.includes(id));
  if (!ids.length) return toast('Choose at least one block to present');
  set({ show: { ids, at: Math.max(0, ids.indexOf(at ?? '')) }, task: null, panel: null, toast: null });
}
export function stepShow(d: 1 | -1) {
  const { show } = now(),
    at = (show?.at ?? 0) + d;
  if (show && show.ids[at]) set({ show: { ...show, at } });
}
export function endShow() {
  const { show } = now(),
    id = show?.ids[show.at];
  set({ show: null });
  if (!id || !find(S.board, id)) return;
  go(id);
  centre(id);
}
