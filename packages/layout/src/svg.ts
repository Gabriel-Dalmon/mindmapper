// A board as an SVG text, for where there is no browser to draw it. What it shows is what `toPNG` does, without pictures.
import { type Content, hexOf, inkOn, borderDash, shapePath, dashOf } from '@mindmapper/format';
import type { Rect } from './types.ts';
import { ENTRY, faceless, layout, REF_MARK } from './layout.ts';
import { edges, extent } from './edges.ts';
import { FONT, widthOf } from './text.ts';

const INK = '#211d2e',
  SIGNS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const safe = (s: string) => s.replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => SIGNS[c]);
const tag = (name: string, has: Record<string, string | number | undefined>, inside = '') =>
  `<${name}${Object.entries(has)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? Math.round(v * 10) / 10 : safe(v!)}"`)
    .join('')}${inside ? `>${inside}</${name}>` : '/>'}`;
/** `middle` centres it on x; y is its middle. */
const words = (s: string, x: number, y: number, font: string, fill: string, middle = false) => {
  const [, weight, size, family] = font.match(/^(\d+) (\d+)px (.*)$/)!;
  return tag(
    'text',
    {
      x,
      y: y + +size * 0.35,
      'font-weight': weight,
      'font-size': size,
      'font-family': family,
      fill,
      'text-anchor': middle ? 'middle' : undefined,
    },
    safe(s),
  );
};

/** Null when there is nothing to draw. Blocks need positions (`prepare`), and colours of a theme come with `themed`. */
export function toSVG(board: Content & { id?: string }, root: string | null = null): string | null {
  const map = layout(board, root),
    box = extent(board, map, root);
  if (!box) return null;
  const out: string[] = [];
  const draw = (r: Rect) => {
    const col = hexOf(r.b.color),
      fx = r.x + (r.face?.x ?? 0),
      fy = r.y + (r.face?.y ?? 0),
      ink = r.box || r.look === 'label' ? INK : inkOn(r.b.color),
      middle = r.look === 'portrait';
    const body = (has: Record<string, string | number | undefined>) =>
      out.push(
        r.b.shape
          ? tag('path', { d: shapePath(r.b.shape, r.w, r.h, r.x, r.y), ...has })
          : tag('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 12, ...has }),
      );
    if (r.box) {
      body({ fill: '#fff' });
      body({ fill: col, 'fill-opacity': '0.24', ...(!r.b.border && { stroke: col, 'stroke-width': 2 }) });
    } else if (r.look !== 'label') body({ fill: col });
    if (r.pic) {
      const { x, y, w, h } = r.pic;
      out.push(
        tag('rect', { x: r.x + x, y: r.y + y, width: w, height: h, fill: '#fff', 'fill-opacity': '0.6' }),
        tag('path', { d: faceless(r.x + x, r.y + y, w, h), fill: col }),
      );
    }
    if (r.b.border) {
      const { width, color } = r.b.border;
      body({
        fill: 'none',
        stroke: color ? hexOf(color) : INK,
        'stroke-width': width,
        'stroke-dasharray': borderDash(r.b.border) || undefined,
      });
    }
    const text = (ls: string[], y: number, lh: number, font: string) =>
      ls.forEach((l, i) =>
        out.push(words(l, middle ? fx + r.w / 2 : fx + 14, fy + y + lh * (i + 0.5), font, ink, middle)),
      );
    text(r.title, r.titleY, r.lh, r.look === 'label' ? FONT.l : FONT.t);
    text(r.kind, r.kindY, 18, FONT.k);
    text(r.rows, r.rowsY, 19, FONT.f);
    text(r.note, r.noteY, 19, FONT.n);
    for (const { text, x, y, head } of r.listed?.lines ?? [])
      out.push(words(text, fx + 14 + x, fy + r.listed!.y + y + ENTRY / 2, head ? FONT.f : FONT.n, ink));
    let x = fx + 14;
    const y = fy + r.marksY + 3;
    if (r.marks.includes('more')) {
      for (let i = 0; i < 3; i++, x += 6) out.push(tag('circle', { cx: x + 2, cy: y, r: 2, fill: ink }));
      x += 4;
    }
    if (r.marks.includes('refs')) {
      out.push(
        tag('path', {
          d: REF_MARK,
          transform: `translate(${x} ${y - 4.5})`,
          fill: 'none',
          stroke: ink,
          'stroke-width': 1.5,
        }),
      );
      x += 13;
    }
    if (r.marks.includes('hidden'))
      out.push(tag('circle', { cx: x + 3, cy: y, r: 2.5, fill: 'none', stroke: ink, 'stroke-width': 1.5 }));
    for (const m of r.mini?.rects ?? []) {
      const has = { fill: hexOf(m.color), stroke: INK, 'stroke-width': 1 },
        [x, y] = [fx + 14 + m.x, fy + r.mini!.y + m.y];
      out.push(
        m.shape
          ? tag('path', { d: shapePath(m.shape, m.w, m.h, x, y), ...has })
          : tag('rect', { x, y, width: m.w, height: m.h, rx: 3, ...has }),
      );
    }
  };
  const rs = [...map.values()].filter((r) => r.visible).sort((a, b) => a.depth - b.depth),
    es = edges(board, map, root);
  rs.filter((r) => r.box || r.b.shape).forEach(draw);
  for (const { link, d, tip } of es) {
    const w = link.width ?? 2.5,
      has = {
        fill: 'none',
        stroke: link.color ? hexOf(link.color) : INK,
        'stroke-width': w,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      };
    out.push(tag('path', { d, ...has, 'stroke-dasharray': dashOf(link.line, w) || undefined }));
    if (tip) out.push(tag('path', { d: tip, ...has }));
  }
  rs.filter((r) => !r.box && !r.b.shape).forEach(draw);
  for (const { link, x, y } of es)
    if (link.label) {
      const w = widthOf(link.label, FONT.k) + 18;
      out.push(
        tag('rect', {
          x: x - w / 2,
          y: y - 11,
          width: w,
          height: 22,
          rx: 11,
          fill: '#fff',
          stroke: INK,
          'stroke-width': 1.5,
        }),
        words(link.label, x, y, FONT.k, INK, true),
      );
    }
  const [x, y, w, h] = [box.x - 32, box.y - 32, box.w + 64, box.h + 64].map(Math.round);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">
${tag('rect', { x, y, width: w, height: h, fill: '#fff' })}
${out.join('\n')}
</svg>
`;
}
