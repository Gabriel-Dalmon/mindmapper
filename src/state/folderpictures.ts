// The pictures of a project in its folder: ordinary image files, each called by its id. A picture never changes under the
// same id, so one that is there needs no second look.
import { PICTURES, type Board } from '@mindmapper/format';
import { bring, pictureOf, shrink } from '../core/pictures';
import { pause } from './filed';

const idsIn = (boards: Board[]) => [...new Set(boards.flatMap((b) => b.blocks.flatMap((x) => x.picture ?? [])))],
  subfolder = (dir: FileSystemDirectoryHandle, create = false) => dir.getDirectoryHandle(PICTURES, { create });
/** The image files by the id they are called after. */
async function filesIn(dir: FileSystemDirectoryHandle) {
  const out = new Map<string, FileSystemFileHandle>();
  for await (const h of dir.values())
    if (h.kind === 'file' && /\.(jpe?g|png|webp)$/i.test(h.name)) out.set(h.name.replace(/\.\w+$/, ''), h);
  return out;
}
/** Writes those that are not there yet. */
export async function writePictures(dir: FileSystemDirectoryHandle, boards: Board[]) {
  const ids = idsIn(boards).filter((id) => pictureOf(id));
  if (!ids.length) return;
  const sub = await subfolder(dir, true),
    there = await filesIn(sub);
  for (const id of ids.filter((id) => !there.has(id))) {
    const out = await (await sub.getFileHandle(id + '.jpg', { create: true })).createWritable();
    await out.write(await (await fetch(pictureOf(id)!)).blob());
    await out.close();
  }
}
/** Files that could not be read as a picture, as they were then: tried again once they have changed. */
const bad = new Map<string, number>();
/** Fetches those this browser does not have. */
export async function readPictures(dir: FileSystemDirectoryHandle, boards: Board[]) {
  const ids = idsIn(boards).filter((id) => !pictureOf(id));
  if (!ids.length) return;
  const sub = await subfolder(dir).catch(() => null);
  if (!sub) return;
  const there = await filesIn(sub),
    look = () =>
      Promise.all(ids.flatMap((id) => there.get(id) ?? []).map((h) => h.getFile().catch(() => null))).then((all) =>
        all.filter((f) => f !== null),
      ),
    first = (await look()).filter((f) => bad.get(f.name) !== f.size);
  if (!first.length) return;
  await pause(300); // another program may be in the middle of writing them
  const all: Record<string, string> = {};
  for (const file of await look()) {
    if (first.find((f) => f.name === file.name)?.size !== file.size) continue;
    try {
      all[file.name.replace(/\.\w+$/, '')] = await shrink(file);
    } catch {
      bad.set(file.name, file.size);
    }
  }
  if (Object.keys(all).length && !(await bring(all))) for (const f of first) bad.set(f.name, f.size); // no room
}
