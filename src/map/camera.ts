// Where the board's map is looking, and how to bring something into view.
import { flushSync } from 'react-dom';
import { $ } from '../dom';
import { areaOf } from '../core/spacing';
import { extent } from '../core/edges';
import { union } from '../core/layout';
import { S } from '../core/store';
import type { Box, Spot } from '../core/types';
import { ui } from '../state/ui';
import { Looking } from './looking';
import { scene } from './scene';
import { look } from './sight';

let drawnZ = 0;
export const camera = new Looking(
  () => $('stage'),
  () => {
    const { root } = ui.getState();
    return 'blockplan.view.' + S.board.id + (root ? '.' + root : ''); // each subgraph remembers its own view
  },
  (at) => {
    const { x, y, z } = at,
      grid = $('grid');
    let g = 24 * z;
    while (g < 14) g *= 2;
    if (drawnZ !== z) {
      drawnZ = z;
      grid.style.backgroundSize = `${g}px ${g}px`;
      $('stage').style.setProperty('--iz', String(Math.min(3, Math.max(0.6, 1 / z))));
    }
    grid.style.transform = `translate(${x % g}px,${y % g}px)`;
    $('world').style.transform = `translate(${x}px,${y}px) scale(${z})`;
    look(at);
  },
);
addEventListener('resize', () => look(camera));
/** The part of the stage no panel covers. */
function area() {
  // Where things are is read from the page, so what was just opened or closed must be on it.
  flushSync(() => {});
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
  if (b) return camera.fit(b, a, { most: 1.2, dx: 32, dy: 40 });
  Object.assign(camera, { x: a.w / 2, y: a.y + a.h / 2, z: 1 });
  camera.draw();
}
/** Goes back to where this board or subgraph was last looked at. */
export const restore = () => void (camera.restore() || fit());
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
  camera.draw();
}
/** The middle of the map, on the board. */
export const middle = (): Spot => {
  const r = camera.box();
  return { x: (r.width / 2 - camera.x) / camera.z, y: (r.height / 2 - camera.y) / camera.z };
};
export const toWorld = (x: number, y: number): Spot => {
  const r = camera.box();
  return { x: (x - r.left - camera.x) / camera.z, y: (y - r.top - camera.y) / camera.z };
};
