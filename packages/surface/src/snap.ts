// Lining a block up with others while it is moved.
import type { Box } from './types.ts';

/** A line along which edges or middles meet, drawn from one block to the other. */
export interface Guide {
  x: number;
  y: number;
  w: number;
  h: number;
}
const spots = (at: number, size: number) => [at, at + size / 2, at + size];
/** How far to go, along one side, for the nearest edge or middle to meet one of the others. */
function nearest(at: number, size: number, others: [at: number, size: number][], reach: number) {
  let best: number | null = null;
  for (const mine of spots(at, size))
    for (const o of others)
      for (const theirs of spots(...o)) {
        const by = theirs - mine;
        if (Math.abs(by) <= Math.min(reach, Math.abs(best ?? Infinity))) best = by;
      }
  return best;
}
/** The small step that lines `a` up with what is around it, if anything is within `reach`, and the lines that show it. */
export function snap(a: Box, others: Box[], reach: number): { dx: number; dy: number; guides: Guide[] } {
  const x = nearest(
      a.x,
      a.w,
      others.map((o) => [o.x, o.w]),
      reach,
    ),
    y = nearest(
      a.y,
      a.h,
      others.map((o) => [o.y, o.h]),
      reach,
    ),
    at = { ...a, x: a.x + (x ?? 0), y: a.y + (y ?? 0) },
    guides: Guide[] = [];
  const meets = (p: number, ofs: number[]) => ofs.some((o) => Math.abs(o - p) < 0.5);
  if (x !== null)
    for (const p of spots(at.x, at.w)) {
      const on = others.filter((o) => meets(p, spots(o.x, o.w)));
      if (!on.length) continue;
      const top = Math.min(at.y, ...on.map((o) => o.y));
      guides.push({ x: p, y: top, w: 0, h: Math.max(at.y + at.h, ...on.map((o) => o.y + o.h)) - top });
    }
  if (y !== null)
    for (const p of spots(at.y, at.h)) {
      const on = others.filter((o) => meets(p, spots(o.y, o.h)));
      if (!on.length) continue;
      const left = Math.min(at.x, ...on.map((o) => o.x));
      guides.push({ x: left, y: p, w: Math.max(at.x + at.w, ...on.map((o) => o.x + o.w)) - left, h: 0 });
    }
  return { dx: x ?? 0, dy: y ?? 0, guides };
}
