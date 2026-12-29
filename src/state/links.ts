// Drawing arrows, and changing a link by its dots on the map.
import { edges } from '../core/edges';
import { isRegion } from '../core/layout';
import { nameOf, rootOf } from '../core/tree';
import { bendLike, bendsFrom, canvasOf, isLoose, nextLinkId, reframe, shift } from '../core/links';
import { contains, middleOf } from '../core/shape';
import { change, S } from '../core/store';
import type { Bend, Board, Dot, Edge, Link, Rect, RectMap, Spot } from '../core/types';
import { camera, reveal } from '../map/camera';
import { scene, sceneLinks } from '../map/scene';
import { go, start, tapLink } from './moving';
import { lastDirection, linkOf } from './edits';
import { toast, undoToast } from './messages';
import { doing, ui } from './ui';

const now = ui.getState,
  set = ui.setState;
const round = (p: Spot): Spot => ({ x: Math.round(p.x), y: Math.round(p.y) }),
  far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) * camera.z;
export const edgeOf = (id: string | null): Edge | undefined =>
  id ? sceneLinks().find((e) => e.link.id === id) : undefined;

/** The card a finger is on. What holds other blocks is ground to draw on, so an end there stays loose. */
export function cardAt(p: Spot, map: RectMap = scene()): string | null {
  let best: Rect | null = null;
  for (const r of map.values())
    if (r.visible && over(r, p) && (!best || r.depth > best.depth || (best.b.shape && !r.b.shape))) best = r;
  return best && !best.box && !isRegion(best.b) ? best.b.id : null;
}
const over = (r: Rect, p: Spot) =>
  r.poly ? contains(r.poly, p.x - r.x, p.y - r.y) : p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/* Drawing one: a tap where it starts, a tap where it ends */
export const startArrow = () => start({ name: 'arrow' });
export function drawTo(p: Spot) {
  const { root } = now(),
    first = doing('arrow')?.first,
    id = cardAt(p) ?? '',
    here = round(p);
  if (!first) return set({ task: { name: 'arrow', first: { id, p: here } } });
  if (id ? id === first.id : far(first.p, here) < 24) return;
  // two blocks may be in different subgraphs; a loose end cannot be seen from elsewhere
  if (!!id !== !!first.id && rootOf(S.board, id || first.id) !== root) return toast('That block is on another canvas');
  let made = '';
  set({ task: null });
  change((b) => {
    const l: Link = { id: (made = nextLinkId(b.links)), from: first.id, to: id, dir: lastDirection(), label: '' };
    if (!first.id) l.start = first.p;
    if (!id) l.end = here;
    if (!first.id && !id && root) l.on = root;
    b.links.push(l);
  });
  tapLink(made);
}

/** Another one like it, a little aside. */
export function duplicateArrow(id: string) {
  let made = '';
  change((b) => {
    const l = { ...structuredClone(linkOf(b, id)), id: (made = nextLinkId(b.links)) };
    shift([l], 28, 28);
    b.links.push(l);
  });
  tapLink(made);
}
/** Brings a link into view, on the canvas it is on. */
export function showLink(id: string) {
  const l = linkOf(S.board, id);
  if (isLoose(l)) set({ root: canvasOf(S.board, l), sel: null, task: null });
  else go(l.from);
  tapLink(id);
}

/* Its dots */
export interface Grip {
  what: 'end' | 'via' | 'mid' | 'all';
  /** Which end: 0 or 1. Which bend, or the bend a new one goes before. */
  i: number;
  p: Spot;
}
/** What of a link a finger can take hold of. */
export const grips = ({ dots }: Pick<Edge, 'dots'>): Grip[] => [
  ...[dots[0], dots.at(-1)!].map((p, i): Grip => ({ what: 'end', i, p })),
  ...dots.slice(1, -1).map((p, i): Grip => ({ what: 'via', i, p })),
  ...dots.slice(1).map((_, i): Grip => ({ what: 'mid', i, p: middleOf(dots, i) })),
];
/** A link being changed by a finger, as it was when that began. */
export interface Held extends Grip {
  id: string;
  key: string;
  edge: Edge;
  link: Link;
  via: Bend[];
  map: RectMap;
}
/** What is under a finger. `line`: it is on the selected link itself, which moves as a whole when both ends are loose. */
export function gripAt(p: Spot, line: boolean): Held | undefined {
  const { link, task } = now(),
    edge = task ? undefined : edgeOf(link);
  if (!edge) return;
  let best: Grip | undefined,
    least = 24;
  for (const g of grips(edge)) {
    const d = far(g.p, p) + (g.what === 'mid' ? 6 : 0);
    if (d < least) {
      least = d;
      best = g;
    }
  }
  if (!best && line && !edge.link.from && !edge.link.to) best = { what: 'all', i: 0, p };
  if (!best) return;
  return {
    ...best,
    id: edge.link.id,
    key: 'grip' + Date.now(),
    edge,
    link: edge.link,
    via: linkOf(S.board, edge.link.id).via ?? [],
    map: scene(),
  };
}
/** Ties an end to a block, or leaves it at a point. The bends stay where they are. */
function setEnd(b: Board, h: Held, id: string, p: Spot) {
  const l = linkOf(b, h.id),
    { root } = now(),
    [end, spot] = h.i ? (['to', 'end'] as const) : (['from', 'start'] as const);
  l[end] = id;
  if (id) delete l[spot];
  else l[spot] = round(p);
  if (!l.from && !l.to && root) l.on = root;
  else delete l.on;
  if (!h.via.length) return;
  const [e] = edges({ ...b, links: [l] }, h.map, root);
  if (e) l.via = reframe(h.via, h.edge.frame, e.frame);
}
const endOf = (h: Held) => (h.i ? h.link.to : h.link.from),
  otherOf = (h: Held) => (h.i ? h.link.from : h.link.to);
/** Where an end would be tied if let go here. Still on its own block, it stays tied to that. */
function tieAt(h: Held, p: Spot) {
  const was = h.map.get(endOf(h)),
    id = was?.visible && over(was, p) ? was.b.id : cardAt(p, h.map);
  return id === otherOf(h) ? null : id;
}
/** A loose end can only be seen on the canvas its link is on, so a link into a subgraph keeps both its blocks. */
const mayLoosen = (h: Held) => !otherOf(h) || rootOf(S.board, otherOf(h)) === now().root;
export function pullGrip(h: Held, to: Spot) {
  if (h.what === 'end') {
    const aim = tieAt(h, to);
    if (aim !== now().aim) set({ aim });
    if (mayLoosen(h)) change((b) => setEnd(b, h, '', to), h.key);
  } else if (h.what === 'all')
    change((b) => {
      const l = linkOf(b, h.id);
      Object.assign(l, { start: h.link.start, end: h.link.end });
      shift([l], to.x - h.p.x, to.y - h.p.y);
    }, h.key);
  else {
    const old = h.what === 'via' ? h.via[h.i] : undefined,
      at = [...bendsFrom(h.edge.frame, [[to.x, to.y]])[0], ...(old?.slice(2) ?? [])] as Bend;
    change((b) => void (linkOf(b, h.id).via = h.via.toSpliced(h.i, old ? 1 : 0, at)), h.key);
  }
}
export function dropGrip(h: Held, to: Spot) {
  if (h.what !== 'end') return;
  const id = tieAt(h, to),
    was = endOf(h);
  set({ aim: null });
  if (id) change((b) => setEnd(b, h, id, to), h.key);
  else if (!mayLoosen(h)) toast('Links into a subgraph need a block at both ends');
  else if (was) undoToast(`Disconnected from ${nameOf(S.board, was)}`);
}
/** A tap on a bend takes it out. */
export function tapGrip(h: Held) {
  if (h.what === 'all') return tapLink(h.id);
  if (h.what !== 'via') return;
  change((b) => setVia(linkOf(b, h.id), h.via.toSpliced(h.i, 1)));
}
/** Gives a link the bends of a line changed by hand. */
export function reshapeLink(id: string, dots: Dot[]) {
  const e = edgeOf(id);
  if (e) change((b) => bendLike(linkOf(b, id), e.frame, dots));
  tapLink(id);
}
export function setVia(l: Link, via: Bend[]) {
  if (via.length) l.via = via;
  else {
    delete l.via;
    delete l.angled;
  }
}
/** Moves the map only when part of the link is out of sight or under a panel. */
export function revealLink(id: string) {
  const e = edgeOf(id);
  if (!e) return;
  const xs = e.dots.map((d) => d.x),
    ys = e.dots.map((d) => d.y),
    x = Math.min(...xs),
    y = Math.min(...ys);
  reveal({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y });
}
