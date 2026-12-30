// What makes a board hard to read or leaves it unfinished, found by laying it out as the app does.
import { kidsOf, low, outline, within, type Block, type Board, type Box, type Point } from '@mindmapper/format';
import { edges, FONT, layout, widthOf, type Edge, type Rect } from '@mindmapper/layout';

/** More than this on one canvas is hard to take in, */
const MANY = 30,
  /** a longer name takes more than three lines on a card, */
  LINES = 3,
  /** and a longer label covers what is around it. */
  LABEL = 30,
  /** A canvas this wide and more than twice as wide as high shrinks to nothing on a phone. */
  WIDE = 1800;

/** Whether a line from `a` to `b` goes through a box. */
function through([ax, ay]: Point, [bx, by]: Point, { x, y, w, h }: Box) {
  let from = 0,
    to = 1;
  for (const [at, by_, low, high] of [
    [ax, bx - ax, x, x + w],
    [ay, by - ay, y, y + h],
  ]) {
    if (!by_) {
      if (at <= low || at >= high) return false;
      continue;
    }
    const [s, t] = [(low - at) / by_, (high - at) / by_].sort((p, q) => p - q);
    from = Math.max(from, s);
    to = Math.min(to, t);
  }
  return from < to;
}
const side = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const cross = (a: Point, b: Point, c: Point, d: Point) =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const pieces = (line: Point[]) => line.slice(1).map((p, i): [Point, Point] => [line[i], p]);

/** One line for each thing to look at. The board needs positions. */
export function review(board: Board): string[] {
  const said: string[] = [],
    name = (b: Block) => `[${b.id}] ${b.title || 'Untitled'}`,
    called = (l: Edge) => `${l.link.from} ${l.link.dir} ${l.link.to}`;
  for (const top of [null, ...board.blocks.filter((b) => b.graph)]) {
    const root = top?.id ?? null,
      where = top ? `inside ${name(top)}` : 'on the board';
    if (top && !kidsOf(board, root).length) {
      said.push(`${name(top)} is a subgraph with nothing inside`);
      continue;
    }
    const map = layout(board, root),
      shown = [...map.values()].filter((r) => r.visible);
    if (!shown.length) continue;
    if (shown.length > MANY)
      said.push(`${shown.length} blocks are in sight ${where}: put parts that belong together into a [subgraph]`);
    const right = Math.max(...shown.map((r) => r.x + r.w)) - Math.min(...shown.map((r) => r.x)),
      down = Math.max(...shown.map((r) => r.y + r.h)) - Math.min(...shown.map((r) => r.y));
    if (right > WIDE && right > 2 * down)
      said.push(`it is ${Math.round(right)} wide and only ${Math.round(down)} high ${where}: split or nest wide rows`);
    for (const r of shown)
      if (r.title.length > LINES) said.push(`${name(r.b)} has a long name: move part of it to a note`);
    const lines = edges(board, map, root).map((e) => ({ e, parts: pieces(outline(e.dots, false)) }));
    const apart = (r: Rect, id: string) => !within(board, id, r.b.id) && !within(board, r.b.id, id);
    for (const { e, parts } of lines) {
      const behind = shown.filter(
        (r) =>
          apart(r, e.a) &&
          apart(r, e.b) &&
          // a block around it that is crossed says enough
          !shown.some((o) => o !== r && within(board, r.b.id, o.b.id) && apart(o, e.a) && apart(o, e.b)) &&
          parts.some(([a, b]) => through(a, b, { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 8 })),
      );
      if (behind.length) said.push(`the link ${called(e)} runs behind ${behind.map((r) => name(r.b)).join(', ')}`);
    }
    const cards = shown.filter((r) => !r.box && !r.b.shape),
      over = (a: Box, b: Box, by: number) =>
        a.x + a.w > b.x + by && b.x + b.w > a.x + by && a.y + a.h > b.y + by && b.y + b.h > a.y + by;
    shown.forEach((a, i) => {
      for (const b of shown.slice(i + 1))
        if (!a.b.shape && !b.b.shape && apart(a, b.b.id) && over(a, b, 0))
          said.push(`${name(a.b)} and ${name(b.b)} lie over each other`);
    });
    const tags = lines
      .filter(({ e }) => e.link.label)
      .map(({ e }) => {
        const half = widthOf(e.link.label, FONT.k) / 2 + 9;
        return { e, x: e.x - half, y: e.y - 11, w: 2 * half, h: 22 };
      });
    tags.forEach((a, i) => {
      const its = `the label "${a.e.link.label}" (${called(a.e)})`,
        on = cards.find((r) => over(a, r, 5));
      if (on) said.push(`${its} covers part of ${name(on.b)}`);
      for (const b of tags.slice(i + 1))
        if (over(a, b, 5)) said.push(`${its} and "${b.e.link.label}" (${called(b.e)}) overlap`);
    });
    let n = 0;
    lines.forEach((a, i) => {
      for (const b of lines.slice(i + 1))
        if (a.parts.some(([p, q]) => b.parts.some(([r, s]) => cross(p, q, r, s)))) n++;
    });
    if (n > 3 && n > lines.length / 5) said.push(`links cross ${n} times ${where}`);
  }
  const twice = new Set<string>();
  for (const l of board.links) {
    if (l.label.length > LABEL) said.push(`the link ${l.from} ${l.dir} ${l.to} has a long label: "${l.label}"`);
    const key = [l.from, l.dir, l.to, low(l.label)].join('|');
    if (twice.has(key)) said.push(`the link ${l.from} ${l.dir} ${l.to} is there twice`);
    twice.add(key);
  }
  if (board.structure === 'flow' || board.structure === 'states') {
    // a link to what holds a block, or to something in it, leads there too
    const into = new Set<string>(),
      any = new Set<string>();
    for (const l of board.links) {
      any.add(l.from).add(l.to);
      if (l.dir !== '<->') into.add(l.to);
      else into.add(l.from).add(l.to);
    }
    const start = (b: Block) => /^(start|initial|begin)\b/i.test(b.kind) || !!b.entrance,
      linked = board.blocks.filter((b) => any.has(b.id));
    const lost = linked.filter(
      (b) => !start(b) && !into.has(b.id) && !board.blocks.some((k) => into.has(k.id) && within(board, k.id, b.id)),
    );
    for (const b of lost) said.push(`nothing leads to ${name(b)}: link it, or give it the kind start`);
    const alone = board.blocks.filter(
      (b) => !b.list && !board.blocks.some((k) => any.has(k.id) && (within(board, k.id, b.id) || k.id === b.parent)),
    );
    for (const b of alone)
      if (!b.parent || board.blocks.some((k) => k.parent === b.parent && any.has(k.id)))
        said.push(`${name(b)} is not linked to anything`);
  }
  return said;
}
