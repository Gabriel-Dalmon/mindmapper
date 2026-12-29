// The pictures of a project in its folder: ordinary image files, each called by its id. A picture never changes under the
// same id. When another program changes the file, that is a new picture, and what it holds gives it its id, so that
// every device that sees the change comes to the same one.
import { imageNamed, PICTURES, writePicture, type Board } from '@mindmapper/format';
import type { PictureFile, ProjectFolder } from '../core/boardfiles';
import { bring, pictureOf, shrink } from '../core/pictures';
import { pause } from './filed';

export const picturesOf = (boards: Board[]) => [
  ...new Set(boards.flatMap((b) => b.blocks.flatMap((x) => x.picture ?? []))),
];
const isImage = (name: string) => /\.(jpe?g|png|webp)$/i.test(name),
  subfolder = (dir: FileSystemDirectoryHandle, create = false) => dir.getDirectoryHandle(PICTURES, { create });
/** The image files by the id they are called after. */
async function filesIn(dir: FileSystemDirectoryHandle) {
  const out = new Map<string, FileSystemFileHandle>();
  for await (const h of dir.values())
    if (h.kind === 'file' && isImage(h.name)) out.set(h.name.replace(/\.\w+$/, ''), h);
  return out;
}
async function hashOf(file: Blob) {
  const sum = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(sum)].map((n) => n.toString(16).padStart(2, '0')).join('');
}
const seen = async (file: File): Promise<PictureFile> => ({
  at: file.lastModified,
  size: file.size,
  hash: await hashOf(file),
});
/** The file, once no other program is in the middle of writing it. */
async function calm(h: FileSystemFileHandle) {
  const first = await h.getFile();
  await pause(300);
  const file = await h.getFile();
  return file.size && file.size === first.size && file.lastModified === first.lastModified ? file : null;
}
/** Files that could not be read as a picture, as they were then: tried again once they have changed. */
const bad = new Map<string, number>();
/** Reads files into this browser, each under the id asked for or else that of what it holds. Gives the ids by file. */
async function fetchAll(files: { h: FileSystemFileHandle; id?: string }[]) {
  const all: Record<string, string> = {},
    ids = new Map<FileSystemFileHandle, string>();
  await Promise.all(
    files.map(async ({ h, id }) => {
      try {
        if (bad.get(h.name) === (await h.getFile()).size) return;
        const file = await calm(h);
        if (!file) return;
        try {
          const as = id ?? (await hashOf(file)).slice(0, 24);
          all[as] = await shrink(file);
          ids.set(h, as);
        } catch {
          bad.set(h.name, file.size);
        }
      } catch {} // gone in the meantime
    }),
  );
  if (!ids.size) return ids;
  if (await bring(all)) return ids;
  for (const { h } of files) bad.set(h.name, (await h.getFile()).size); // no room
  return new Map<FileSystemFileHandle, string>();
}

/** Writes those that are not there, or are no longer what they were. */
export async function writePictures(folder: ProjectFolder, boards: Board[]) {
  const ids = picturesOf(boards).filter((id) => pictureOf(id));
  if (!ids.length) return;
  const known = (folder.pictures ??= {}),
    sub = await subfolder(folder.handle, true),
    there = await filesIn(sub);
  for (const id of ids.filter((id) => !there.has(id) || known[id]?.other)) {
    const h = there.get(id) ?? (await sub.getFileHandle(id + '.jpg', { create: true })),
      out = await h.createWritable();
    await out.write(await (await fetch(pictureOf(id)!)).blob());
    await out.close();
    known[id] = await seen(await h.getFile());
  }
}
/** Fetches those this browser does not have. */
export async function readPictures({ handle }: ProjectFolder, boards: Board[]) {
  const ids = picturesOf(boards).filter((id) => !pictureOf(id));
  if (!ids.length) return;
  const sub = await subfolder(handle).catch(() => null),
    there = sub && (await filesIn(sub));
  if (there) await fetchAll(ids.flatMap((id) => (there.has(id) ? { h: there.get(id)!, id } : [])));
}
/** Looks for picture files that another program changed. Gives the new id of each by the one it had. */
export async function changedPictures(folder: ProjectFolder, boards: Board[]) {
  const now = new Map<string, string>(),
    known = (folder.pictures ??= {}),
    sub = await subfolder(folder.handle).catch(() => null);
  if (!sub) return now;
  const there = await filesIn(sub),
    edited: string[] = [];
  for (const id of picturesOf(boards)) {
    const h = there.get(id),
      was = known[id];
    if (!h || !pictureOf(id) || was?.other) continue;
    const file = await h.getFile();
    if (was?.at === file.lastModified && was.size === file.size) continue;
    const is = await seen(file);
    if (!was || was.hash === is.hash) known[id] = is;
    else edited.push(id);
  }
  const got = await fetchAll(edited.map((id) => ({ h: there.get(id)! })));
  for (const id of edited) {
    const h = there.get(id)!,
      as = got.get(h);
    if (!as) continue;
    now.set(id, as);
    known[id] = { ...(await seen(await h.getFile())), other: true };
  }
  return now;
}

/** The file at a path inside the folder. */
async function at(dir: FileSystemDirectoryHandle, path: string) {
  const steps = path.split('/').filter((s) => s && s !== '.'),
    name = steps.pop();
  if (!name || !isImage(name) || steps.includes('..') || /^\w+:/.test(path)) return null;
  try {
    let d = dir;
    for (const s of steps) d = await d.getDirectoryHandle(s);
    return await d.getFileHandle(name);
  } catch {
    // some programs give only the name, wherever the file is
    return steps.length
      ? null
      : subfolder(dir)
          .then((d) => d.getFileHandle(name))
          .catch(() => null);
  }
}
/** The text of a board with images someone named by hand brought in as pictures, and those that are not there. */
export async function withPictures(dir: FileSystemDirectoryHandle, text: string) {
  const lines = text.split('\n'),
    missing: string[] = [];
  for (const [i, line] of lines.entries()) {
    const path = imageNamed(line);
    if (!path) continue;
    const h = await at(dir, path),
      id = h && (await fetchAll([{ h }])).get(h);
    if (id) lines[i] = line.match(/^\s*/)![0] + writePicture(id);
    else missing.push(path);
  }
  return { says: lines.join('\n'), missing };
}
/** Picture files the app has put there or read, that none of these boards and texts name any more. */
export async function unusedPictures({ handle, pictures = {} }: ProjectFolder, boards: Board[], texts: string[]) {
  const sub = await subfolder(handle).catch(() => null);
  if (!sub) return [];
  const used = new Set(picturesOf(boards)),
    all = texts.join('\n');
  return [...(await filesIn(sub))]
    .filter(([id]) => pictures[id] && !used.has(id) && !all.includes(id))
    .map(([, h]) => h.name);
}
export async function removePictures({ handle, pictures }: ProjectFolder, names: string[]) {
  const sub = await subfolder(handle);
  for (const n of names) {
    await sub.removeEntry(n);
    delete pictures?.[n.replace(/\.\w+$/, '')];
  }
}
