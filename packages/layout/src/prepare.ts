// A board that comes from a text, ready to be shown.
import { kidsOf, type Content } from '@mindmapper/format';
import { layout } from './layout.ts';
import { arrange, reflow } from './spacing.ts';

/** Blocks that arrive without positions are arranged, group by group. */
export function prepare<T extends Content>(b: T): T {
  const lost = b.blocks.filter((x) => x.x == null || x.y == null);
  if (!lost.length) return b;
  const groups = new Set(lost.map((x) => x.parent));
  for (const x of lost) {
    x.x = 0;
    x.y = 0;
  }
  const depth = (id: string | null) => {
    let d = 0;
    for (let x = b.blocks.find((k) => k.id === id); x; x = b.blocks.find((k) => k.id === x.parent)) d++;
    return d;
  };
  for (const p of [...groups].sort((a, c) => depth(c) - depth(a))) {
    const ks = kidsOf(b, p),
      fresh = ks.filter((k) => lost.includes(k)),
      old = ks.filter((k) => !lost.includes(k)),
      m = layout(b);
    arrange(b, p, new Set(fresh.map((k) => k.id)));
    if (old.length) {
      const y = Math.max(...old.map((k) => k.y + m.get(k.id)!.h)) + 28;
      for (const k of fresh) k.y += y;
    }
  }
  for (const x of b.blocks) if (!b.blocks.some((k) => k.parent === x.id)) reflow(b, x.id);
  return b;
}
