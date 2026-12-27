import { useMemo, useState } from 'react';
import { marked, search, targets, wordsOf, type Found, type Hit } from '../core/search';
import { list, S } from '../core/store';
import type { Board } from '../core/types';
import { centre } from '../map/camera';
import { go, linkOf, openPanel, plural, tapLink } from '../state/actions';
import { showBoard } from '../state/projects';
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
  if (!showBoard(board.id)) return;
  if (!hit) return;
  if (hit.what === 'idea') return openPanel({ name: 'capture' });
  const at = hit.what === 'link' ? linkOf(S.board, hit.id).from : hit.id;
  go(at);
  centre(at);
  if (hit.what === 'link') tapLink(hit.id);
}
const Marked = ({ text, words }: { text: string; words: string[] }) =>
  marked(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));

/** Picks a target for the block `id` instead of going to what was found. */
interface Pick {
  id: string;
  onPick: (board: Board, block?: string) => void;
}
/** `only`: the ids of the boards to look at, with spaces between them. All of them if left out. */
export function Results({ query, pick, only }: { query: string; pick?: Pick; only?: string }) {
  const boards = useBoards(),
    here = useBoard().id,
    words = wordsOf(query),
    from = pick?.id,
    found = useMemo(() => {
      const near = only?.split(' '),
        all = search(near ? boards.filter((b) => near.includes(b.id)) : boards, query, here);
      return from ? targets(all, here, from) : all;
    }, [boards, query, here, from, only]),
    go = pick ? (board: Board, hit?: Hit) => pick.onPick(board, hit?.id) : show,
    n = found.reduce((sum, f) => sum + f.hits.length + +f.named, 0);
  return (
    <div className="found">
      <p role="status">
        {n
          ? `${plural(n, 'result')} on ${plural(found.length, 'board')}`
          : only !== undefined
            ? 'Nothing found in this project.'
            : 'Nothing found on any board.'}
      </p>
      {found.map((f) => (
        <OnBoard key={f.board.id} {...f} words={words} here={f.board.id === here} onPick={go} />
      ))}
    </div>
  );
}
interface OnBoardProps extends Found {
  words: string[];
  here: boolean;
  onPick: (board: Board, hit?: Hit) => void;
}
function OnBoard({ board, named, hits, words, here, onPick }: OnBoardProps) {
  const [all, setAll] = useState(false),
    more = hits.length - FEW;
  return (
    <section aria-label={board.name}>
      <h3>
        {named ? (
          <Button onClick={() => onPick(board)}>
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
            <Button className="go" onClick={() => onPick(board, h)}>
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
