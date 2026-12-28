// Where the map is looking. Moves with every frame of a gesture, so it goes straight to the page and never through React.
import { flushSync } from 'react-dom';
import { $ } from '../dom';
import { areaOf, extent, layout, union } from '../core/layout';
import { tinted } from '../core/tint';
import { get, put, S } from '../core/store';
import type { Board, Box, RectMap, Spot } from '../core/types';
import { ui } from '../state/ui';

export const camera = { x: 0, y: 0, z: 1 };

let laid: { board: Board; root: string | null; looks: number; tint: string | null; map: RectMap } | null = null;
/** The layout on screen; worked out once per state of the board. */
export function scene(board = S.board): RectMap {
  const { root, looks, tint } = ui.getState();
  if (laid?.board !== board || laid.root !== root || laid.looks !== looks || laid.tint !== tint)
    laid = { board, root, looks, tint, map: layout(tinted(board, tint), root) };
  return laid.map;
}

let frame: DOMRect | null = null,
  drawnZ = 0,
  saveT: ReturnType<typeof setTimeout>;
export const forgetFrame = () => (frame = null);
export const box = () => (frame ||= $('stage').getBoundingClientRect());
addEventListener('resize', forgetFrame);
const key = () => {
  const { root } = ui.getState();
  return 'blockplan.view.' + S.board.id + (root ? '.' + root : ''); // each subgraph remembers its own view
};
export function view() {
  const { x, y, z } = camera,
    grid = $('grid');
  $('world').style.transform = `translate(${x}px,${y}px) scale(${z})`;
  let g = 24 * z;
  while (g < 14) g *= 2;
  if (drawnZ !== z) {
    drawnZ = z;
    grid.style.backgroundSize = `${g}px ${g}px`;
    $('stage').style.setProperty('--iz', String(Math.min(3, Math.max(0.6, 1 / z))));
  }
  grid.style.transform = `translate(${x % g}px,${y % g}px)`;
  clearTimeout(saveT);
  const k = key();
  saveT = setTimeout(() => put(k, JSON.stringify([x, y, z])), 300);
}
/** The part of the stage no panel covers. */
function area() {
  flushSync(() => {}); // a panel that was just opened or closed counts
  const r = $('stage').getBoundingClientRect(),
    sheet = $('sheet'),
    p = sheet.hidden ? null : sheet.getBoundingClientRect();
  let h = r.height;
  if (!p && !$('detail').hidden && r.width < 800) h -= 52; // the detail switch
  if (p && innerWidth >= 800) return { y: 0, w: p.left - r.left, h };
  const y = p ? Math.min(h - 120, Math.max(0, p.bottom - r.top)) : $('legend').hidden ? 0 : 48;
  return { y, w: r.width, h: h - y };
}
/** All there is to see: the blocks and arrows, and around those of a subgraph the shape of its block. */
function whole(): Box | null {
  const map = scene(),
    { root } = ui.getState(),
    all = [extent(S.board, map, root), areaOf(S.board, root, map)].filter((b) => b !== null);
  return all.length ? union(all) : null;
}
export function fit() {
  const b = whole(),
    a = area();
  if (!b) Object.assign(camera, { x: a.w / 2, y: a.y + a.h / 2, z: 1 });
  else {
    const z = Math.min(1.2, Math.max(0.12, Math.min((a.w - 32) / b.w, (a.h - 40) / b.h)));
    Object.assign(camera, { x: (a.w - b.w * z) / 2 - b.x * z, y: a.y + (a.h - b.h * z) / 2 - b.y * z, z });
  }
  view();
}
/** Goes back to where this board or subgraph was last looked at. */
export function restore() {
  try {
    const v = JSON.parse(get(key()) ?? 'null');
    if (v?.length === 3 && v.every(Number.isFinite)) {
      [camera.x, camera.y, camera.z] = v;
      return view();
    }
  } catch {}
  fit();
}
/** Whether any of a block shows. */
export function inSight(id: string) {
  const r = scene().get(id),
    a = area(),
    x = r && r.x * camera.z + camera.x,
    y = r && r.y * camera.z + camera.y;
  return !!r && x! < a.w && x! + r.w * camera.z > 0 && y! < a.y + a.h && y! + r.h * camera.z > a.y;
}
export function centre(id: string) {
  const r = scene().get(id);
  if (r) centreOn(r, area());
}
/** Shows something whole, moving the map only if it has to. */
export function reveal(r: Box) {
  const a = area(),
    x = r.x * camera.z + camera.x,
    y = r.y * camera.z + camera.y,
    g = 20;
  if (x > g && y > a.y + g && x + r.w * camera.z < a.w - g && y + r.h * camera.z < a.y + a.h - g) return;
  const z = Math.min(camera.z, (a.w - 56) / Math.max(1, r.w), (a.h - 56) / Math.max(1, r.h));
  centreOn(r, a, Math.max(0.2, z));
}
function centreOn(r: Box, a: ReturnType<typeof area>, at?: number) {
  let z = at ?? Math.min(1.2, Math.max(camera.z, 0.75));
  if (!at && r.w * z > a.w - 24) z = Math.max(0.3, (a.w - 24) / r.w);
  camera.z = z;
  camera.x = a.w / 2 - (r.x + r.w / 2) * z;
  camera.y = a.y + (r.h * z > a.h - 24 ? 16 - r.y * z : a.h / 2 - (r.y + r.h / 2) * z);
  view();
}
/** The middle of the map, on the board. */
export const middle = (): Spot => {
  const r = box();
  return { x: (r.width / 2 - camera.x) / camera.z, y: (r.height / 2 - camera.y) / camera.z };
};
export const toWorld = (x: number, y: number): Spot => {
  const r = box();
  return { x: (x - r.left - camera.x) / camera.z, y: (y - r.top - camera.y) / camera.z };
};
export function zoom(k: number, cx: number, cy: number) {
  const r = box(),
    z = Math.min(3, Math.max(0.12, camera.z * k)),
    x = cx - r.left,
    y = cy - r.top;
  camera.x = x - ((x - camera.x) * z) / camera.z;
  camera.y = y - ((y - camera.y) * z) / camera.z;
  camera.z = z;
  view();
}
