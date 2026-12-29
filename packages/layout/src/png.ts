// A board as a picture.
import { type Box, type Content, hexOf, inkOn, borderDash, shapePath, dashOf } from '@mindmapper/format';
import type { Rect } from './types.ts';
import { ENTRY, faceless, layout, REF_MARK } from './layout.ts';
import { edges, extent } from './edges.ts';
import { FONT } from './text.ts';

/** Pictures by id, ready to be drawn. */
export type LoadPictures = (ids: string[]) => Promise<Map<string, HTMLImageElement>>;
/** Only in a browser. Null when there is nothing to draw. */
export async function toPNG(
  board: Content & { id?: string },
  root: string | null = null,
  load: LoadPictures = () => Promise.resolve(new Map()),
): Promise<Blob | null> {
  const map = layout(board, root),
    box = extent(board, map, root);
  if (!box) return null;
  const pics = await load([...map.values()].filter((r) => r.pic && r.visible).flatMap((r) => r.b.picture ?? []));
  const W = box.w + 64,
    H = box.h + 64,
    z = Math.min(2, 6000 / Math.max(W, H)),
    c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  c.width = W * z;
  c.height = H * z;
  g.scale(z, z);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.translate(32 - box.x, 32 - box.y);
  g.textBaseline = 'middle';
  const corner = ({ x, y, face }: Rect) => [x + (face?.x ?? 0), y + (face?.y ?? 0)];
  const text = (r: Rect, ls: string[], y: number, lh: number, font: string) => {
    g.font = font;
    const [fx, fy] = corner(r);
    const mid = r.look === 'portrait';
    g.textAlign = mid ? 'center' : 'left';
    ls.forEach((l, i) => g.fillText(l, mid ? fx + r.w / 2 : fx + 14, fy + y + lh * (i + 0.5)));
    g.textAlign = 'left';
  };
  const picture = (r: Rect, at: Box, body: Path2D) => {
    const x = r.x + at.x,
      y = r.y + at.y,
      img = pics.get(r.b.picture ?? ''),
      frame = r.look === 'portrait';
    g.save();
    g.clip(body);
    g.beginPath();
    g.rect(x, y, at.w, at.h);
    g.clip();
    g.fillStyle = '#ffffff99';
    g.fillRect(x, y, at.w, at.h);
    if (img) {
      // fills the place, cut at the sides or mostly below, as on screen
      const k = Math.max(at.w / img.width, at.h / img.height),
        [w, h] = [img.width * k, img.height * k];
      g.drawImage(img, x + (at.w - w) / 2, y + (at.h - h) * 0.3, w, h);
    } else {
      g.fillStyle = hexOf(r.b.color);
      g.fill(new Path2D(faceless(x, y, at.w, at.h)));
    }
    g.restore();
    if (!frame) return;
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.strokeRect(x, y, at.w, at.h);
  };
  const draw = (r: Rect) => {
    const col = hexOf(r.b.color);
    const [fx, fy] = corner(r),
      body = new Path2D(r.b.shape && shapePath(r.b.shape, r.w, r.h, r.x, r.y));
    if (!r.b.shape) body.roundRect(r.x, r.y, r.w, r.h, 12);
    if (r.box) {
      g.fillStyle = '#fff';
      g.fill(body);
      g.globalAlpha = 0.24;
      g.fillStyle = col;
      g.fill(body);
      g.globalAlpha = 1;
      g.strokeStyle = col;
      g.lineWidth = 2;
      if (!r.b.border) g.stroke(body);
    } else if (r.look !== 'label') {
      g.fillStyle = col;
      g.fill(body);
    }
    if (r.pic) picture(r, r.pic, body);
    if (r.b.border) {
      const { width, color } = r.b.border;
      g.save();
      if (!r.b.shape) g.clip(body); // inside the card, as on screen
      g.strokeStyle = color ? hexOf(color) : '#211d2e';
      g.lineWidth = r.b.shape ? width : width * 2;
      g.setLineDash((borderDash(r.b.border) ?? '').split(' ').filter(Boolean).map(Number));
      g.stroke(body);
      g.restore();
    }
    g.fillStyle = r.box || r.look === 'label' ? '#211d2e' : inkOn(r.b.color);
    text(r, r.title, r.titleY, r.lh, r.look === 'label' ? FONT.l : FONT.t);
    text(r, r.kind, r.kindY, 18, FONT.k);
    text(r, r.rows, r.rowsY, 19, FONT.f);
    text(r, r.note, r.noteY, 19, FONT.n);
    for (const { text, x, y, head } of r.listed?.lines ?? []) {
      g.font = head ? FONT.f : FONT.n;
      g.fillText(text, fx + 14 + x, fy + r.listed!.y + y + ENTRY / 2);
    }
    {
      let x = fx + 14;
      const y = fy + r.marksY + 3;
      if (r.marks.includes('more'))
        for (let i = 0; i < 3; i++, x += 6) {
          g.beginPath();
          g.arc(x + 2, y, 2, 0, 7);
          g.fill();
        }
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 1.5;
      if (r.marks.includes('refs')) {
        if (r.marks.includes('more')) x += 4;
        const mark = new Path2D();
        mark.addPath(new Path2D(REF_MARK), { e: x, f: y - 4.5 });
        g.stroke(mark);
        x += 9;
      }
      if (r.marks.includes('hidden')) {
        if (r.marks.length > 1) x += 4;
        g.beginPath();
        g.arc(x + 3, y, 2.5, 0, 7);
        g.stroke();
      }
    }
    const mini = r.mini;
    for (const m of mini?.rects || []) {
      const x = fx + 14 + m.x,
        y = fy + mini!.y + m.y,
        body = new Path2D(m.shape && shapePath(m.shape, m.w, m.h, x, y));
      if (!m.shape) body.roundRect(x, y, m.w, m.h, 3);
      g.fillStyle = hexOf(m.color);
      g.fill(body);
      g.strokeStyle = '#211d2e';
      g.lineWidth = 1;
      g.stroke(body);
    }
  };
  const rs = [...map.values()].filter((r) => r.visible).sort((a, b) => a.depth - b.depth),
    es = edges(board, map, root);
  rs.filter((r) => r.box || r.b.shape).forEach(draw);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const { link, d, tip } of es) {
    const w = link.width ?? 2.5;
    g.strokeStyle = link.color ? hexOf(link.color) : '#211d2e';
    g.lineWidth = w;
    g.setLineDash((dashOf(link.line, w) ?? '').split(' ').filter(Boolean).map(Number));
    g.stroke(new Path2D(d));
    g.setLineDash([]);
    if (tip) g.stroke(new Path2D(tip));
  }
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  g.strokeStyle = '#211d2e';
  rs.filter((r) => !r.box && !r.b.shape).forEach(draw);
  g.font = FONT.k;
  g.textAlign = 'center';
  for (const e of es)
    if (e.link.label) {
      const w = g.measureText(e.link.label).width + 18;
      g.beginPath();
      g.roundRect(e.x - w / 2, e.y - 11, w, 22, 11);
      g.fillStyle = '#fff';
      g.fill();
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = '#211d2e';
      g.fillText(e.link.label, e.x, e.y);
    }
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
