// Giving ideas from the inbox a place.
import { change, newId, S } from '../core/store';
import { freeSpot, reflow } from '../core/spacing';
import { must, nameOf } from '../core/tree';
import { layout } from '../core/layout';
import { randomColor } from '../core/palette';
import type { Board, Spot } from '../core/types';
import { fit } from '../map/camera';
import { ui } from './ui';
import { toast, openPanel, closePanel, undoToast } from './messages';
import { blank } from '../core/blank';
import { select } from './moving';

const now = ui.getState;
/** Gives an idea from the inbox a place: in a block, in its note, or at a point on the map. */
export function placeIdea(at: number, as: 'block' | 'note', id: string | null, p?: Spot) {
  const text = (S.board.inbox[at] || '').trim();
  if (!text) return toast('Write something first');
  if (!id && as === 'note') return toast('Tap a block to add this to its note');
  change((b) => {
    b.inbox.splice(at, 1);
    if (id && as === 'note') {
      addNote(b, id, text);
      return;
    }
    const nb = blank(newId(b), { title: text, color: randomColor(b.blocks), parent: id || now().root }),
      m = layout({ detail: b.detail, blocks: [{ ...nb, parent: null }], links: [] }).get(nb.id)!,
      c = id || !p ? { x: 0, y: 0 } : { x: p.x - m.w / 2, y: p.y - m.h / 2 };
    Object.assign(nb, freeSpot(b, nb.parent, m.w, m.h, c.x, c.y));
    b.blocks.push(nb);
    reflow(b, nb.id);
  });
  nextIdea(
    at,
    id ? `${as === 'note' ? 'Added to the note of' : 'Put inside'} ${nameOf(S.board, id)}` : 'Placed on the board',
  );
}
export function addNote(b: Board, id: string, text: string) {
  const it = must(b, id);
  it.note = it.note ? it.note + '\n' + text : text;
  reflow(b, id);
}
/** On to the next idea; `said` reports the last one in the panel, so no message covers the map tapped next. */
export function nextIdea(at: number, said: string) {
  const n = S.board.inbox.length;
  if (n) return openPanel({ name: 'sort', at: at >= n ? 0 : at, said });
  closePanel();
  undoToast(said + '. Inbox is empty');
}
export function sortIdeas(at: number) {
  select(null);
  openPanel({ name: 'sort', at });
  fit();
}
