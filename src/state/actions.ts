// What a person can do, whichever button, key or gesture it came from.
import { flushSync } from 'react-dom';
import * as store from '../core/store';
import { change, newId, S } from '../core/store';
import {
  arrange,
  find,
  forgetText,
  freeSpot,
  kidsOf,
  layout,
  must,
  nameOf,
  randomColor,
  reflow,
  rootOf,
  seat,
  settle,
  within,
  WIDTH,
} from '../core/layout';
import { bringPatterns } from '../core/kinds';
import { canvasOf, copied, isLoose, nextLinkId, shift } from '../core/links';
import { patterns } from '../core/projects';
import type { Block, Board, Content, Detail, Direction, Link, Ref, Spot, Structure } from '../core/types';
import { STRUCTURE_HINTS } from '../core/structures';
import { status } from '../core/backup';
import { readPlan } from '../core/present';
import { repoint } from '../core/refs';
import { copyAll, dropAll, placeAll, removeAll } from '../core/several';
import { centre, fit, middle, restore, reveal } from '../map/camera';
import { scene } from '../map/scene';
import { applyTheme } from '../themes/apply';
import type { Mode } from '../themes/theme';
import { THEMES, type ThemeId } from '../themes/themes';
import { doing, ui, type Panel, type Task } from './ui';

const set = ui.setState,
  now = ui.getState;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const untitled = (b: { title: string }) => b.title || 'Untitled';

/* Messages */
let toastT: ReturnType<typeof setTimeout>;
export function toast(text: string, label?: string, run?: () => unknown, ms = 5000) {
  clearTimeout(toastT);
  set({ toast: { text, label, run } });
  toastT = setTimeout(hideToast, ms);
}
export const hideToast = () => set({ toast: null });
export const undoToast = (text: string) => toast(text, 'Undo', store.undo);

/* Panels. Drawn before the call returns, because a phone opens its keyboard only for a focus given during the tap itself. */
export const openPanel = (panel: Panel) => flushSync(() => set({ panel }));
export const closePanel = () => set({ panel: null });

/* Keeping the screen true to the board: runs after every change to it, undo included. */
function follow() {
  const board = S.board;
  if (now().board !== board.id) {
    set({
      board: board.id,
      root: store.get('blockplan.root.' + board.id) || null,
      sel: null,
      link: null,
      task: null,
      lift: null,
      aim: null,
      atlas: null,
      show: null,
      tint: store.get('blockplan.tint.' + board.id) || null,
    });
    clean(board);
    return restore();
  }
  if (clean(board)) restore();
  if (!store.saved) toast('This browser is not saving. Back up before you leave.');
}
/** What is left of a task on this board, or null when what it was about is gone. */
function still(board: Board, task: Task): Task | null {
  const here = (id: string | null | undefined) => !id || !!find(board, id);
  switch (task.name) {
    case 'link':
      return task.from.every(here) ? task : null;
    case 'arrow':
      return here(task.first?.id) ? task : null;
    case 'pick':
      return [...task.ids].every(here) ? task : { ...task, ids: new Set([...task.ids].filter(here)) };
    case 'shape':
      return here(task.id) && here(task.parent) && (!task.link || board.links.some((l) => l.id === task.link))
        ? task
        : null;
  }
}
/** Drops whatever points at something that is gone. True when the subgraph on screen was. */
function clean(board: Board) {
  const { root: was, sel, link, task, panel, walk, show } = now(),
    ids = show?.ids.filter((id) => find(board, id)),
    trail = walk?.filter((id) => find(board, id)).filter((id, i, all) => id !== all[i - 1]);
  let root = was;
  while (root && !find(board, root)?.graph) root = rootOf(board, root);
  const gone =
    ((panel?.name === 'block' || panel?.name === 'point' || panel?.name === 'path' || panel?.name === 'compare') &&
      !find(board, panel.id)) ||
    (panel?.name === 'moveOut' && !panel.ids.every((id) => find(board, id))) ||
    (panel?.name === 'link' && !board.links.some((l) => l.id === panel.id)) ||
    (panel?.name === 'next' && !find(board, panel.start)) ||
    (panel?.name === 'sort' && !board.inbox.length);
  if (walk && !trail?.length) store.put('blockplan.walking', '');
  set({
    root,
    walk: trail?.length ? trail : null,
    ...(show && ids!.length < show.ids.length
      ? { show: ids!.length ? { ids: ids!, at: Math.min(show.at, ids!.length - 1) } : null }
      : {}),
    sel: sel && find(board, sel) && rootOf(board, sel) === root ? sel : null,
    link: link && board.links.some((l) => l.id === link) ? link : null,
    task: task && still(board, task),
    ...(gone ? { panel: null } : {}),
  });
  return root !== was;
}

export function setTint(tint: string | null) {
  store.put('blockplan.tint.' + S.board.id, tint ?? '');
  set({ tint });
}

/* Moving around */
export const select = (sel: string | null) => set({ sel, link: null, task: null });
/** Starts something on the map, which ends what was going on there. */
export const start = (task: Task, sel: string | null = null) =>
  set({ task, sel, link: null, panel: null, toast: null });
export const endTask = () => set({ task: null });
/** Shows a block on the map, opening whatever hides it. */
export function go(id: string) {
  set({ root: rootOf(S.board, id), sel: id, link: null, task: null });
  change((b) => {
    for (let p = find(b, must(b, id).parent); p && !p.graph; p = find(b, p.parent))
      if (p.open === false) {
        p.open = true;
        reflow(b, p.id);
      }
  });
}
export function editBlock(id: string, focus = false) {
  openPanel({ name: 'block', id, focus });
  centre(id);
}
export function addNext(start: string) {
  openPanel({ name: 'next', start });
  centre(start);
}
export function jump(id: string) {
  go(id);
  editBlock(id);
}
export function enter(root: string | null) {
  const sorting = now().panel?.name === 'sort';
  // a link may lead to another canvas, so that goes on
  set({ root, sel: null, link: null, task: doing('link'), toast: null, ...(sorting ? {} : { panel: null }) });
  if (sorting) fit();
  else restore();
}
const GONE = 'The target of this shortcut no longer exists.';
/** Goes to where a ref points. A subgraph is entered, unless its own block is wanted; any other block is shown on the map. */
export function visit({ board, block }: Pick<Ref, 'board' | 'block'>, inside = true) {
  if (board !== S.board.id && !store.open(board)) return toast(GONE);
  set({ atlas: null });
  if (!block) return closePanel();
  const b = find(S.board, block);
  if (!b) return toast(GONE);
  if (b.graph && inside) return enter(block);
  closePanel();
  go(block);
  centre(block);
}
/** The next block tapped is linked from these. */
export const startLink = (from: string[]) => start({ name: 'link', from }, from.length === 1 ? from[0] : null);
export function tapLink(id: string, focus = false) {
  set({ link: id, sel: null, task: null });
  openPanel({ name: 'link', id, focus });
}

/* Walk mode: one block at a time, moving along its links */
/** `walk` holds every step, for Back. */
export function setWalk(walk: string[]) {
  set({ walk, been: new Set([...now().been, ...walk]) });
  store.put('blockplan.walk.' + S.board.id, JSON.stringify(walk));
}
export function startWalk(id?: string | null) {
  let old: string[] = [];
  try {
    old = JSON.parse(store.get('blockplan.walk.' + S.board.id) ?? '[]').filter((x: string) => find(S.board, x));
  } catch {}
  const at = id || old.at(-1) || S.board.links[0]?.from || S.board.blocks[0]?.id;
  if (!at) return toast('Add a block first, then walk through the board');
  set({ task: null, panel: null, toast: null, been: new Set(), over: [], jot: '' });
  setWalk(old.at(-1) === at ? old : [at]);
  store.put('blockplan.walking', S.board.id);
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
  store.put('blockplan.walking', '');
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
  store.put('blockplan.walking', '');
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

/* Changing the board */
export const blank = (id: string, b: Partial<Block>): Block => ({
  id,
  title: '',
  kind: '',
  note: '',
  detail: '',
  fields: [],
  color: 'plain',
  parent: null,
  x: 0,
  y: 0,
  open: true,
  ...b,
});
export const linkOf = (b: Content, id: string) => b.links.find((l) => l.id === id)!;
export const ARROWS: [Direction, string][] = [
  ['->', '→ One-way'],
  ['--', '— Plain'],
  ['<->', '↔ Two-way'],
];
/** The kind of arrow used last. */
export const lastDirection = () => ARROWS.find(([d]) => d === store.get('blockplan.dir'))?.[0] ?? '->';
export function addLink(b: Content, from: string, to: string): Link {
  b.links.push({ id: nextLinkId(b.links), from, to, dir: lastDirection(), label: '' });
  return b.links.at(-1)!;
}
/** Moves the loose ends on a canvas along when the blocks on it move. Fully loose arrows can change canvas with it. */
function carryLoose(links: Link[], dx: number, dy: number, on?: string | null) {
  shift(links, dx, dy);
  for (const l of links)
    if (on !== undefined && !l.from && !l.to) {
      if (on) l.on = on;
      else delete l.on;
    }
}
const looseOn = (b: Content, canvas: string | null) => b.links.filter((l) => isLoose(l) && canvasOf(b, l) === canvas);
/** A new block, linked from others if it was tapped for them. */
export function createAt(p: Spot, from: string[] = []) {
  const id = newId(S.board);
  change((b) => {
    const at = { x: Math.round(p.x - WIDTH / 2), y: Math.round(p.y - 24) };
    b.blocks.push(blank(id, { color: randomColor(b.blocks), parent: now().root, ...at }));
    for (const f of from) addLink(b, f, id);
    reflow(b, id);
  });
  select(id);
  editBlock(id, true);
}

/* One block or more. `ids` holds none that is inside another of them. */
export function removeBlocks(ids: string[]) {
  let n = 0;
  change((b) => (n = removeAll(b, scene(), now().root, ids)));
  set({ sel: null, task: null, panel: null });
  undoToast(n > 1 ? `${n} blocks deleted` : 'Block deleted');
}
/** Puts copies beside them, and returns their ids. */
export function copyBlocks(ids: string[]) {
  let fresh: string[] = [];
  change((b) => {
    const root = rootOf(b, ids[0]);
    fresh = copyAll(b, layout(b, root), root, ids);
  });
  return fresh;
}
export function duplicate(id: string) {
  const [fresh] = copyBlocks([id]);
  if (now().panel) return jump(fresh);
  go(fresh);
  reveal(scene().get(fresh)!);
  undoToast('Block duplicated');
}
/** Puts them into another block, or on the board itself, in a free place. */
export function moveInto(ids: string[], parent: string | null) {
  change((b) => {
    const root = rootOf(b, ids[0]);
    placeAll(b, layout(b, root), root, ids, parent);
  });
  if (ids.length === 1) return jump(ids[0]);
  if (parent) go(parent);
  else set({ root: null, task: null });
  closePanel();
  undoToast(`${ids.length} blocks moved to ${parent ? nameOf(S.board, parent) : S.board.name}`);
}
/** Moves them a little, each in its own place. */
export function nudge(ids: string[], dx: number, dy: number) {
  change((b) => dropAll(b, scene(), now().root, ids, { dx, dy, into: null, stay: true }), 'nudge ' + ids.join(' '));
}
/** Links them to one block. Of several, those already linked to it are left as they are. */
export function linkBlocks(from: string[], to: string) {
  const joined = (id: string) =>
      S.board.links.some((l) => (l.from === id && l.to === to) || (l.from === to && l.to === id)),
    ids = from.filter((id) => id !== to && (from.length === 1 || !joined(id)));
  let made = '';
  change((b) => {
    for (const id of ids) made = addLink(b, id, to).id;
  });
  if (from.length === 1) return tapLink(made, true);
  select(to);
  if (ids.length) undoToast(`${plural(ids.length, 'link')} to ${nameOf(S.board, to)}`);
  else toast('They are all linked to it already');
}
export function makeSubgraph(id: string) {
  change((b) => {
    const it = must(b, id),
      r = layout(b).get(id)!;
    if (it.shape && kidsOf(b, id).length) it.area = { x: r.sx, y: r.sy, w: r.w }; // it lies around them as it did
    const inner = b.links.filter(
      (l) => isLoose(l) && (l.from || l.to) && (l.from || l.to) !== id && within(b, l.from || l.to, id),
    );
    if (!it.graph) carryLoose(inner, -r.x - r.ox, -r.y - r.oy);
    it.graph = true;
    reflow(b, id);
  });
  enter(id);
}
/** Turns a subgraph back into an ordinary block that shows its contents in place. */
export function flatten(id: string) {
  change((b) => {
    const it = must(b, id),
      ks = kidsOf(b, id),
      arrows = looseOn(b, id),
      was = ks[0] && { x: ks[0].x, y: ks[0].y };
    it.graph = false;
    it.open = true;
    if (it.shape) {
      delete it.area;
      seat(b, id);
    } else if (ks.length) {
      const x = Math.min(...ks.map((k) => k.x)),
        y = Math.min(...ks.map((k) => k.y));
      for (const k of ks) {
        k.x -= x;
        k.y -= y;
      }
    }
    reflow(b, id);
    const m = layout(b),
      to = ks[0] ? m.get(ks[0].id)! : m.get(id)!;
    carryLoose(arrows, to.x - to.sx - (was?.x ?? 0), to.y - to.sy - (was?.y ?? 0), rootOf(b, id));
  });
  jump(id);
}
/** Copies a saved board in as a subgraph: into a block, or into a new one. */
export function insertBoard(src: Board, into: string | null) {
  const id = into ?? newId(S.board);
  change((b) => {
    if (!into) {
      const c = middle(),
        at = { x: Math.round(c.x - WIDTH / 2), y: Math.round(c.y - 40) };
      b.blocks.push(blank(id, { title: src.name, color: randomColor(b.blocks), parent: now().root, ...at }));
    }
    const it = must(b, id),
      old = kidsOf(b, id),
      m = layout(b),
      ids = new Map<string, string>();
    it.graph = true;
    it.title ||= src.name;
    const low = Math.max(...old.map((k) => k.y + m.get(k.id)!.h)) + 40,
      dy = old.length ? low - Math.min(...kidsOf(src, null).map((k) => k.y)) : 0;
    for (const s of src.blocks) {
      const n = newId(b);
      ids.set(s.id, n);
      b.blocks.push({ ...s, id: n, y: s.y + (s.parent ? 0 : dy) });
    }
    bringPatterns(b, patterns(src));
    for (const s of src.blocks) must(b, ids.get(s.id)!).parent = (s.parent && ids.get(s.parent)) || id;
    for (const l of src.links) {
      const c = copied(l, ids, id)!;
      if (canvasOf(src, l) === null) shift([c], 0, dy);
      b.links.push({ id: nextLinkId(b.links), ...c });
    }
    const copies = src.blocks.map((s) => must(b, ids.get(s.id)!));
    // what the board says about itself is now about its copy, down to the board as a whole
    repoint(b, copies, (r) => (r.board === src.id ? { board: b.id, block: r.block ? ids.get(r.block)! : id } : null));
    reflow(b, id);
  });
  set({ sel: id, panel: null });
  centre(id);
  undoToast(`${src.name} is now inside ${nameOf(S.board, id)}`);
}
export function tidy() {
  change((b) => arrange(b, now().root));
  fit();
}
export function foldAll(open: boolean) {
  change((b) => {
    for (const x of b.blocks) if (!x.graph && kidsOf(b, x.id).length) x.open = open;
    if (open) for (const x of b.blocks) if (!kidsOf(b, x.id).length) reflow(b, x.id);
  });
  fit();
}
/** Arranges the board once, as one undo. Later edits are never rearranged. */
export function setStructure(structure: Structure) {
  if (structure === S.board.structure) return;
  change((b) => {
    b.structure = structure;
    arrange(b);
  });
  fit();
  undoToast(`Arranged as ${STRUCTURE_HINTS[structure].label.toLowerCase()}`);
}

type Place = [id: string, parent: string | null, x: number, y: number];
const places = (b: Board) => b.blocks.map((x): Place => [x.id, x.parent, x.x, x.y]),
  same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Where blocks stood at each level of detail, valid while nobody moves them.
let memory: { board?: string; left?: Place[]; at: Partial<Record<Detail, Place[]>> } = { at: {} };
export function setDetail(level: Detail) {
  const was = S.board;
  if (was.detail === level) return;
  if (memory.board !== was.id || !same(memory.left, places(was))) memory = { board: was.id, at: {} };
  memory.at[was.detail] = places(was);
  const back = new Map(memory.at[level]?.map((p) => [p[0], p]));
  change((b) => {
    b.detail = level;
    for (const x of b.blocks) {
      const p = back.get(x.id);
      if (p && p[1] === x.parent) [, , x.x, x.y] = p;
    }
    settle(b); // bigger cards push their neighbours aside
  });
  memory.left = places(S.board);
  fit();
}
/** Gives an idea from the inbox a place: in a block, in its note, or at a point on the map. */
export function placeIdea(at: number, as: 'block' | 'note', id: string | null, p?: Spot) {
  const text = (S.board.inbox[at] || '').trim();
  if (!text) return toast('Write something first');
  if (!id && as === 'note') return toast('Tap a block to add this to its note');
  change((b) => {
    b.inbox.splice(at, 1);
    if (id && as === 'note') {
      addNote(b, id, text);
      return;
    }
    const nb = blank(newId(b), { title: text, color: randomColor(b.blocks), parent: id || now().root }),
      m = layout({ detail: b.detail, blocks: [{ ...nb, parent: null }], links: [] }).get(nb.id)!,
      c = id || !p ? { x: 0, y: 0 } : { x: p.x - m.w / 2, y: p.y - m.h / 2 };
    Object.assign(nb, freeSpot(b, nb.parent, m.w, m.h, c.x, c.y));
    b.blocks.push(nb);
    reflow(b, nb.id);
  });
  nextIdea(
    at,
    id ? `${as === 'note' ? 'Added to the note of' : 'Put inside'} ${nameOf(S.board, id)}` : 'Placed on the board',
  );
}
export function addNote(b: Board, id: string, text: string) {
  const it = must(b, id);
  it.note = it.note ? it.note + '\n' + text : text;
  reflow(b, id);
}
/** On to the next idea; `said` reports the last one in the panel, so no message covers the map tapped next. */
export function nextIdea(at: number, said: string) {
  const n = S.board.inbox.length;
  if (n) return openPanel({ name: 'sort', at: at >= n ? 0 : at, said });
  closePanel();
  undoToast(said + '. Inbox is empty');
}
export function sortIdeas(at: number) {
  select(null);
  openPanel({ name: 'sort', at });
  fit();
}

/* Boards and files */
/** For what changes boards other than the open one. */
export const boardsChanged = () => set({ boards: now().boards + 1, due: status().due });
/** After the open board was removed: the most recent one, or a new one. */
export function openAny() {
  const first = store.list()[0];
  if (first) store.open(first.id);
  else store.create({ name: 'New board' });
}
export async function copyText(text: string, box?: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    box?.focus();
    box?.select();
    toast(box ? 'Copy was blocked. The text is selected, so copy it by hand.' : 'Copy was blocked by the browser.');
  }
}
/** True only if the file was handed over. */
export async function download(ext: string, data: string | Blob | null | Promise<Blob | null>, name = S.board.name) {
  try {
    const file = (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'board') + '.' + ext,
      made = await data;
    if (made === null) throw new Error('nothing to save');
    const a = document.createElement('a');
    a.download = file;
    a.href = URL.createObjectURL(new Blob([made]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('File ready');
    return true;
  } catch {
    toast('The file could not be made. Use Copy.');
    return false;
  }
}

/* The look */
const isTheme = (id: string | null): id is ThemeId => !!id && Object.hasOwn(THEMES, id),
  isMode = (m: string | null): m is Mode => m === 'auto' || m === 'light' || m === 'dark';
export function setLookTo(look: { theme?: ThemeId; mode?: Mode }) {
  const { theme, mode, looks } = { ...now(), ...look };
  applyTheme(THEMES[theme], mode);
  store.put('blockplan.theme', theme);
  store.put('blockplan.mode', mode);
  set({ theme, mode, looks: looks + 1 });
}
export function startLook() {
  const theme = store.get('blockplan.theme'),
    mode = store.get('blockplan.mode');
  const look = { theme: isTheme(theme) ? theme : ('classic' as const), mode: isMode(mode) ? mode : ('auto' as const) };
  applyTheme(THEMES[look.theme], look.mode);
  set({ ...look, snap: store.get('blockplan.snap') === 'on' });
}
/** Text was measured with another font until now. */
export function remeasure() {
  forgetText();
  set({ looks: now().looks + 1 });
}

/** Whether a block that is moved lines up with others. */
export function setSnap(snap: boolean) {
  store.put('blockplan.snap', snap ? 'on' : '');
  set({ snap });
}

/** Call once, when the map is on the page. */
export function startFollowing() {
  store.onChange(follow);
  ui.subscribe((s, was) => {
    if (s.root !== was.root && s.board === was.board) store.put('blockplan.root.' + s.board, s.root || '');
  });
  follow();
}
