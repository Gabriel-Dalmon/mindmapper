// Pictures on blocks. Each is kept once, small, under a key of its own; a block only names it, so edits and undo stay light.
import { BOARD, dump, get, makeId, put, remove, STARTER, TEMPLATE } from './store';
import type { Block, Loose } from './types';

const PICTURE = 'blockplan.picture.',
  SIDE = 360,
  DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/,
  DAY = 864e5;
export const pictureKey = (id: string) => PICTURE + id;
export const isPictureId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v);
export const isPicture = (v: unknown): v is string => typeof v === 'string' && v.length < 6e5 && DATA.test(v);
/** The picture as an address an image can show, or undefined when it is not in this browser. */
export const pictureOf = (id: string | undefined) => (id && get(PICTURE + id)) || undefined;
/** Keeps a picture and returns its id, or null when storage is full. */
export function keep(data: string): string | null {
  const id = makeId();
  if (put(PICTURE + id, data)) return id;
  remove(id, PICTURE);
  return null;
}
/** The pictures these boards use, by id. */
export function picturesIn(boards: Loose[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const b of boards)
    for (const { picture } of (Array.isArray(b?.blocks) ? b.blocks : []) as Partial<Block>[]) {
      const data = isPictureId(picture) ? pictureOf(picture) : undefined;
      if (data) out[picture!] = data;
    }
  return out;
}
/** Removes pictures nothing uses any more. Only at the start, when no undo could bring one back, and never a recent one. */
export function sweep() {
  const kept = [BOARD, TEMPLATE, STARTER].flatMap((at) => dump(at).map((d) => d.raw ?? ''));
  for (const { id } of dump(PICTURE))
    if (Date.now() - parseInt(id.slice(0, 8), 36) > DAY && !kept.some((raw) => raw.includes(id))) remove(id, PICTURE);
}
/** Makes a photo small enough to keep many of. Rejects when the browser cannot read it. */
export async function shrink(file: Blob): Promise<string> {
  const img = await createImageBitmap(file),
    k = Math.min(1, SIDE / Math.min(img.width, img.height), (SIDE * 2) / Math.max(img.width, img.height)),
    c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  g.fillStyle = '#fff'; // a JPEG has no see-through parts
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL('image/jpeg', 0.8);
}
/** Ready to be drawn, by id. */
export async function loaded(ids: Iterable<string>) {
  const out = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const src = pictureOf(id);
      if (!src) return;
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
        out.set(id, img);
      } catch {}
    }),
  );
  return out;
}
