// Boards and files coming and going.
import * as store from '../core/store';
import { S } from '../core/store';
import { toast } from './messages';

/* Boards and files */
/** After the open board was removed: the most recent one, or a new one. */
export function openAny() {
  const first = store.list()[0];
  if (first) store.open(first.id);
  else store.create({ name: 'New board' });
}
export async function copyText(text: string, box?: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    box?.focus();
    box?.select();
    toast(box ? 'Copy was blocked. The text is selected, so copy it by hand.' : 'Copy was blocked by the browser.');
  }
}
/** A name for a file, without its ending. */
export const named = (name: string) => name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'board';
/** True only if the file was handed over. */
export async function download(ext: string, data: string | Blob | null | Promise<Blob | null>, name = S.board.name) {
  try {
    const file = named(name) + '.' + ext,
      made = await data;
    if (made === null) throw new Error('nothing to save');
    const a = document.createElement('a');
    a.download = file;
    a.href = URL.createObjectURL(new Blob([made]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('File ready');
    return true;
  } catch {
    toast('The file could not be made. Use Copy.');
    return false;
  }
}
