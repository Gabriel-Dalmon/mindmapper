// The address follows what is open, so Back undoes one step of moving around, a reload returns to the same place,
// and a place can be bookmarked. Boards live in this browser only, so an address means nothing in another one.
//   #/project/<project>[/blocks | /timeline]
//   #/<board>[/in/<subgraph>][/block/<id>[/edit] | /link/<id>[/edit] | /walk/<id> | /show/<id> | /outline | /table | /dates | /timeline]
// It is a hash because the site is static files: a real path would not be found after a reload.
import { find, nameOf, rootOf } from '../core/layout';
import { project } from '../core/projects';
import { dump, onChange, open, put, S } from '../core/store';
import { centre, inSight } from '../map/camera';
import { openList } from '../views/list';
import { closeViews, openViews, show, useView, type Tab } from '../views/state';
import {
  editBlock,
  endShow,
  endWalk,
  enter,
  go,
  select,
  startShow,
  startWalk,
  tapLink,
  toast,
  walkBack,
} from './actions';
import { openAtlas } from './projects';
import { cancelShape } from './shape';
import { ui, type ProjectPage } from './ui';

export interface Route {
  /** A project's map. The board behind it is not named. */
  project?: string;
  /** The project's list of blocks, or their timeline. */
  page?: ProjectPage;
  board: string;
  in?: string;
  block?: string;
  link?: string;
  walk?: string;
  show?: string;
  views?: Tab;
  edit?: boolean;
}
export function parse(hash: string): Route | null {
  if (!hash.startsWith('#/')) return null;
  let parts: string[];
  try {
    parts = hash.slice(2).split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  const [board, ...rest] = parts;
  if (!board) return null;
  if (board === 'project')
    return rest[0]
      ? {
          board: '',
          project: rest[0],
          ...(rest[1] === 'blocks' && { page: 'blocks' }),
          ...(rest[1] === 'timeline' && { page: 'dates' }),
        }
      : null;
  const r: Route = { board };
  for (let i = 0; i < rest.length; i++) {
    const p = rest[i];
    if (p === 'outline' || p === 'table' || p === 'dates' || p === 'timeline') r.views = p;
    else if (p === 'edit') r.edit = true;
    else if ((p === 'in' || p === 'block' || p === 'link' || p === 'walk' || p === 'show') && rest[i + 1])
      r[p] = rest[++i];
  }
  return r;
}
export function write(r: Route) {
  if (r.project)
    return (
      '#/project/' + encodeURIComponent(r.project) + (r.page ? { blocks: '/blocks', dates: '/timeline' }[r.page] : '')
    );
  const parts = [r.board];
  for (const k of ['in', 'block', 'link', 'walk', 'show'] as const) if (r[k]) parts.push(k, r[k]);
  if (r.views) parts.push(r.views);
  else if (r.edit) parts.push('edit');
  return '#/' + parts.map(encodeURIComponent).join('/');
}

/** One entry of the browser's history. */
interface Entry {
  /** The address, with ! while a panel without an address of its own is open. */
  key: string;
  /** The key of the entry before it. */
  prev?: string;
}
interface Place extends Entry {
  url: string;
  /** The canvas, and what is open on top of it. */
  canvas: string;
  over: string;
}
function here(): Place {
  const { root, sel, link, panel, walk, show, views, atlas, list, shaping, drawing } = ui.getState(),
    r: Route = { board: S.board.id, in: root ?? undefined };
  if (atlas) {
    const canvas = write({ board: '', project: atlas }),
      url = write({ board: '', project: atlas, page: list || undefined });
    return { url, key: url + (panel ? '!' : ''), canvas, over: panel ? '!' : list ? 'list' : '' };
  }
  let over = '';
  if (walk) {
    r.walk = walk.at(-1);
    over = 'walk';
  } else if (show) {
    r.show = show.ids[show.at];
    over = 'show';
  } else if (views) {
    r.views = useView.getState().tab;
    over = 'views';
  } else {
    if (panel?.name === 'block') r.block = panel.id;
    else if (panel?.name === 'link') r.link = panel.id;
    else if (sel) r.block = sel;
    else if (link) r.link = link;
    if (panel?.name === 'block' || panel?.name === 'link') {
      r.edit = true;
      over = panel.name + ' ' + panel.id;
    } else if (panel || shaping || drawing) over = '!';
  }
  const url = write(r);
  return { url, key: url + (over === '!' ? '!' : ''), canvas: write({ board: r.board, in: r.in }), over };
}

let at: Place,
  going = false, // back to the entry before, on the app's own account
  goingT: ReturnType<typeof setTimeout>;
function record(next: Place, how: 'push' | 'replace') {
  at = { ...next, prev: how === 'push' ? at.key : at?.prev };
  const entry: Entry = { key: at.key, prev: at.prev };
  try {
    history[how === 'push' ? 'pushState' : 'replaceState'](entry, '', next.url);
  } catch {} // browsers refuse when it happens too often; the next step catches up
}
function title() {
  const { atlas } = ui.getState();
  if (atlas) {
    document.title = `${project(atlas)?.name ?? 'Project'} · Mindmapper`;
    return;
  }
  const { root, sel, walk } = ui.getState(),
    id = walk?.at(-1) ?? sel ?? root;
  document.title = [id && nameOf(S.board, id), S.board.name, 'Mindmapper'].filter(Boolean).join(' · ');
}
/** Going somewhere adds a step to go back over; selecting does not. Returning to the last place takes its step away. */
function follow() {
  title();
  if (going) return;
  const next = here();
  if (next.key === at.key) return;
  if (at.prev === next.key) {
    going = true;
    clearTimeout(goingT);
    goingT = setTimeout(arrived, 1000);
    return history.back();
  }
  const { sel } = ui.getState(),
    moved =
      next.canvas !== at.canvas ||
      (next.over ? next.over !== at.over : sel && at.over.startsWith('block ') && at.over !== 'block ' + sel); // from a card straight to another block
  record(next, moved && at.over !== '!' ? 'push' : 'replace');
}
function arrived() {
  clearTimeout(goingT);
  going = false;
  const entry = history.state as Entry | null,
    next = here();
  at = { ...next, prev: entry?.prev };
  if (entry?.key !== next.key) record(next, 'replace');
}
let queued = false;
function soon() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    follow();
  });
}

export const isHere = (id: string) => dump().some((d) => d.id === id);
/** Shows what an address stands for. `fresh`: it was typed or followed, so bring the block into view as well. */
export function apply(r: Route, fresh: boolean) {
  const known = isHere(r.board),
    was = ui.getState();
  if (was.shaping) cancelShape();
  if (r.project) {
    if (was.walk) endWalk();
    if (was.show) endShow();
    if (was.views) closeViews();
    return r.page ? openList(r.project, r.page) : openAtlas(r.project);
  }
  if (was.walk && (!r.walk || r.board !== S.board.id)) endWalk();
  if (was.show && (!r.show || r.board !== S.board.id)) endShow();
  if (was.views && (!r.views || r.board !== S.board.id)) closeViews();
  ui.setState({ panel: null, linking: null, drawing: null, atlas: null });
  if (!known || (r.board !== S.board.id && !open(r.board)))
    return toast('That board is not in this browser. Boards stay where they were made.');
  const { board } = S,
    block = r.block && find(board, r.block) ? r.block : null,
    link = r.link && board.links.some((l) => l.id === r.link) ? r.link : null,
    inside = r.in && find(board, r.in)?.graph ? r.in : null,
    root = block ? rootOf(board, block) : inside;
  if (root !== ui.getState().root) enter(root);
  if (r.walk) {
    const step = ui.getState().walk?.lastIndexOf(r.walk) ?? -1;
    if (step >= 0) walkBack(step);
    else startWalk(find(board, r.walk) ? r.walk : null);
  } else if (r.show) startShow(r.show);
  else if (r.views) {
    put('blockplan.viewtab', r.views);
    if (ui.getState().views) show({ tab: r.views });
    else openViews();
  } else if (block) {
    if (fresh) {
      go(block);
      centre(block);
    } else {
      select(block);
      if (was.sel !== block && !inSight(block)) centre(block);
    }
    if (r.edit) editBlock(block);
  } else if (link) {
    if (r.edit) tapLink(link);
    else ui.setState({ sel: null, link });
  } else {
    select(null);
    if (r.block || r.link || (r.in && !inside)) toast('What this address points to is no longer on the board.');
  }
}
/** Call once, when the first board is on screen. */
export function startRoutes() {
  const entry = history.state as Entry | null;
  at = { ...here(), prev: entry?.prev };
  record(here(), 'replace');
  title();
  ui.subscribe(soon);
  useView.subscribe(soon);
  onChange(soon);
  addEventListener('popstate', (e) => {
    if (going) return arrived();
    const r = parse(location.hash);
    if (r) apply(r, !e.state);
    arrived();
  });
}
