// Which part of the map is drawn. The camera moves with every frame and never through React, so this changes only when it
// nears the edge of what is drawn, and then to half a screen more on every side.
import { useMemo } from 'react';
import { create } from 'zustand';
import { hullOf, type Edge } from '@mindmapper/layout';
import type { Box } from '@mindmapper/format';
import type { Looking } from '@mindmapper/surface';

/** Up to here everything is drawn wherever one looks, which keeps all of it in reach of a keyboard and a screen reader. */
const MANY = 150;
const hulls = new WeakMap<Edge, Box>();
/** Asked for every link with every step of a drag, so each is worked out once. */
function hull(e: Edge) {
  const known = hulls.get(e) ?? hullOf(e);
  hulls.set(e, known);
  return known;
}
const useDrawn = create<Box>()(() => ({ x: 0, y: 0, w: 0, h: 0 }));

const holds = (a: Box, b: Box) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h,
  meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export function look(at: Looking) {
  const { width, height } = at.box(),
    see = { x: -at.x / at.z, y: -at.y / at.z, w: width / at.z, h: height / at.z },
    drawn = useDrawn.getState();
  if (holds(drawn, see) && drawn.w < see.w * 4) return;
  useDrawn.setState({ x: see.x - see.w / 2, y: see.y - see.h / 2, w: see.w * 2, h: see.h * 2 });
}
/** Whether a block or a link is to be drawn, on a map of so many blocks. */
export function useSight(blocks: number) {
  const drawn = useDrawn(),
    all = blocks <= MANY;
  return useMemo(
    () => ({
      block: (r: Box) => all || meet(r, drawn),
      link: (e: Edge) => all || meet(hull(e), drawn),
    }),
    [all, drawn],
  );
}
