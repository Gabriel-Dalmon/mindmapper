import { useMemo, useState } from 'react';
import { marked, search, wordsOf, type Found, type Hit } from '../core/search';
import { list, open, S } from '../core/store';
import type { Board } from '../core/types';
import { centre } from '../map/camera';
import { closePanel, go, linkOf, openPanel, plural, tapLink } from '../state/actions';
import { useBoard, useUi } from '../state/ui';
import { Button } from '../ui/controls';

const FEW = 6;
/** Every saved board, read again when one changes. */
export function useBoards() {
  const board = useBoard(),
    changed = useUi((s) => s.boards);
  return useMemo(() => list(), [board, changed]); // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
}
function show(board: Board, hit?: Hit) {
  closePanel();
  if (board.id !== S.board.id && !open(board.id)) return;
  if (!hit) return;
  if (hit.what === 'idea') return openPanel({ name: 'capture' });
  const at = hit.what === 'link' ? linkOf(S.board, hit.id).from : hit.id;
  go(at);
  centre(at);
  if (hit.what === 'link') tapLink(hit.id);
}
const Marked = ({ text, words }: { text: string; words: string[] }) =>
  marked(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));

export function Results({ query }: { query: string }) {
  const boards = useBoards(),
    here = useBoard().id,
    words = wordsOf(query),
    found = useMemo(() => search(boards, query, here), [boards, query, here]),
    n = found.reduce((sum, f) => sum + f.hits.length + +f.named, 0);
  return (
    <div className="found">
      <p role="status">
        {n ? `${plural(n, 'result')} on ${plural(found.length, 'board')}` : 'Nothing found on any board.'}
      </p>
      {found.map((f) => (
        <OnBoard key={f.board.id} {...f} words={words} here={f.board.id === here} />
      ))}
    </div>
  );
}
function OnBoard({ board, named, hits, words, here }: Found & { words: string[]; here: boolean }) {
  const [all, setAll] = useState(false),
    more = hits.length - FEW;
  return (
    <section aria-label={board.name}>
      <h3>
        {named ? (
          <Button onClick={() => show(board)}>
            <Marked text={board.name.normalize('NFC')} words={words} />
          </Button>
        ) : (
          board.name
        )}
        {here && <small> open now</small>}
      </h3>
      <ul>
        {(all ? hits : hits.slice(0, FEW)).map((h) => (
          <li key={h.what + h.id}>
            <Button className="go" onClick={() => show(board, h)}>
              <Marked text={h.title} words={words} />
              {h.path && <small>in {h.path}</small>}
              {h.text && (
                <small>
                  <Marked text={h.text} words={words} />
                </small>
              )}
            </Button>
          </li>
        ))}
      </ul>
      {!all && more > 0 && (
        <Button look="act" onClick={() => setAll(true)}>
          Show {more} more
        </Button>
      )}
    </section>
  );
}
