// Adding a typed list of blocks and links to the open board.
import { parse } from './formats';
import { bringPatterns, followKind } from './kinds';
import { find, freeSpot, kidsOf, layout, must, randomColor, reflow } from './layout';
import { canvasOf, isLoose, shift } from './links';
import { patterns } from './projects';
import { HERE, repoint } from './refs';
import { change, prepare, S } from './store';
import type { Parsed, Spot } from './types';

interface Where {
  root: string | null;
  into: string | null;
  centre: Spot;
}
/**
 * Adds what `text` describes: inside the block `into`, or on the canvas of `root` around `centre`.
 * Returns how many blocks came in and what to select, or a message when the text is no use.
 */
export function quickAdd(text: string, where: Where) {
  let got: Parsed;
  try {
    got = parse(
      text,
      S.board.blocks.map((b) => b.id),
    );
  } catch {
    return 'That text could not be read';
  }
  if (!got.blocks.length) return 'Write at least one block name';
  // A link line may name a block that is already on the board.
  for (const n of [...got.blocks]) {
    const old =
      !n.parent &&
      got.links.some((l) => l.from === n.id || l.to === n.id) &&
      !kidsOf(got, n.id).length &&
      !text.split('\n').some((l) => l.trim().replace(/^[-*] /, '') === n.title) &&
      S.board.blocks.find((b) => b.title.toLowerCase() === n.title.toLowerCase());
    if (!old) continue;
    got.blocks.splice(got.blocks.indexOf(n), 1);
    for (const l of got.links) {
      if (l.from === n.id) l.from = old.id;
      if (l.to === n.id) l.to = old.id;
    }
  }
  return addParts(got, where);
}
/** Adds blocks whose ids are free on the open board, with the links between them. */
export function addParts(got: Parsed, { root, into, centre }: Where) {
  got.blocks.forEach((n, i) => {
    if (!got.given.get(n.id)?.color) n.color = randomColor(i ? got.blocks.slice(0, i) : S.board.blocks);
  });
  const kinds = patterns(S.board);
  bringPatterns(kinds, got);
  for (const n of got.blocks) {
    const { color } = n;
    followKind(kinds, n);
    if (got.given.get(n.id)?.color) n.color = color; // a colour written in the text wins
  }
  got.structure = S.board.structure;
  got.detail = S.board.detail;
  prepare(got);
  const tops = got.blocks.filter((b) => !b.parent);
  const moved = { x: 0, y: 0 };
  change((b) => {
    if (tops.length) {
      const m = layout(got),
        x0 = Math.min(...tops.map((t) => t.x)),
        y0 = Math.min(...tops.map((t) => t.y)),
        w = Math.max(...tops.map((t) => t.x + m.get(t.id)!.w)) - x0,
        h = Math.max(...tops.map((t) => t.y + m.get(t.id)!.h)) - y0,
        at = freeSpot(b, into ?? root, w, h, into ? 0 : centre.x - w / 2, into ? 0 : centre.y - h / 2);
      moved.x = Math.round(at.x) - x0;
      moved.y = Math.round(at.y) - y0;
      for (const t of tops) {
        t.x += Math.round(at.x) - x0;
        t.y += Math.round(at.y) - y0;
        t.parent = into ?? root;
      }
    }
    b.blocks.push(...got.blocks);
    bringPatterns(b, got);
    repoint(b, got.blocks, (r) => (r.board === HERE ? { ...r, board: b.id } : null));
    let n = b.links.length;
    for (const l of got.links) {
      do n++;
      while (b.links.some((x) => x.id === 'l' + n));
      const it = { ...l, id: 'l' + n };
      if (isLoose(l) && canvasOf(got, l) === null) {
        shift([it], moved.x, moved.y);
        if (!l.from && !l.to && root) it.on = root;
      }
      b.links.push(it);
    }
    if (into && find(b, into)) {
      must(b, into).open = true;
      reflow(b, into);
    }
  });
  return { count: got.blocks.length, placed: tops.length > 0, select: tops.length === 1 ? tops[0].id : into };
}
