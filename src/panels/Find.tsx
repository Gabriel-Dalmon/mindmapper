// Finds a text on the open board or in its project, and puts another in its place.
import { useState } from 'react';
import { pieces, replaceOn, spotted, type Spotted, type Wanted } from '../core/replace';
import { S } from '../core/store';
import type { Board } from '../core/types';
import { centre } from '../map/camera';
import { editAll } from '../state/changing';
import { showLink } from '../state/links';
import { openPanel, plural, toast } from '../state/messages';
import { go } from '../state/moving';
import { showBoard, useProject } from '../state/projects';
import { useBoards } from '../state/stored';
import { boardsOf } from '../state/theme';
import { ui, useBoard, useUi } from '../state/ui';
import { Button, Check, Row, Segmented, TextInput } from '../ui/controls';
import { Results } from './Search';
import { Sheet } from './Sheet';

/** How many places are listed; all of them are replaced. */
const SHOWN = 60;
interface Place extends Spotted {
  board: Board;
}
export function Find({ replace = false }: { replace?: boolean }) {
  const board = useBoard(),
    home = useProject(),
    all = useBoards(),
    query = useUi((s) => s.finding),
    [near, setNear] = useState(false),
    [swapping, setSwapping] = useState(replace),
    boards = boardsOf(near && home ? home.id : null, all),
    only = boards.map((b) => b.id).join(' ');
  return (
    <Sheet
      title="Find"
      tools={
        <Button look="act" aria-pressed={swapping} onClick={() => setSwapping(!swapping)}>
          Replace
        </Button>
      }
    >
      <TextInput
        id="f-find"
        value={query}
        autoFocus
        placeholder={near ? 'Find in the project' : 'Find on this board'}
        aria-label="Find"
        enterKeyHint="search"
        onFocus={(e) => e.target.select()}
        onText={(finding) => ui.setState({ finding })}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {home && (
        <Segmented
          label="Where"
          options={[
            ['', 'This board'],
            [home.id, home.name],
          ]}
          value={near ? home.id : ''}
          onPick={(k) => setNear(!!k)}
        />
      )}
      {swapping ? (
        <Replacing boards={boards} query={query} open={board.id} />
      ) : (
        query.trim() && <Results query={query} only={only} stay />
      )}
    </Sheet>
  );
}
function Replacing({ boards, query, open }: { boards: Board[]; query: string; open: string }) {
  const [to, setTo] = useState(''),
    [whole, setWhole] = useState(false),
    want = { find: query, to, whole },
    places = boards.flatMap((board) =>
      spotted(board, { find: query, to: '', whole }).map((p): Place => ({ ...p, board })),
    ),
    n = places.reduce((sum, p) => sum + p.count, 0),
    on = boards.filter((b) => places.some((p) => p.board === b));
  const run = (some: Board[], count: number, only?: string) => {
    const back = editAll(some, (b) => replaceOn(b, want, only));
    toast(`${plural(count, 'place')} changed`, 'Undo', back);
  };
  return (
    <>
      <TextInput
        id="f-replace"
        value={to}
        placeholder="Replace with"
        aria-label="Replace with"
        enterKeyHint="done"
        onText={setTo}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <Check checked={whole} onPick={setWhole}>
        Whole words only
      </Check>
      {query.trim() && (
        <>
          <Row>
            <Button look="fill" disabled={!n} onClick={() => run(on, n)}>
              {to.trim() || !n ? 'Replace all' : 'Remove all'}
            </Button>
            <p role="status">
              {n
                ? plural(n, 'place') + (on.length > 1 ? ` on ${plural(on.length, 'board')}` : '')
                : 'Nothing found in names, fields, notes, links and ideas.'}
            </p>
          </Row>
          <ul className="found swaps">
            {places.slice(0, SHOWN).map((p) => (
              <li key={p.board.id + p.key}>
                <Button className="go" onClick={() => show(p)}>
                  <Preview text={p.text} want={want} />
                  <small>
                    {[p.part, p.part !== 'Name' && p.title, p.board.id !== open && p.board.name]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </Button>
                <Button look="act" onClick={() => run([p.board], p.count, p.key)}>
                  {to.trim() ? 'Replace' : 'Remove'}
                </Button>
              </li>
            ))}
          </ul>
          {places.length > SHOWN && <p>And {places.length - SHOWN} more.</p>}
        </>
      )}
    </>
  );
}
function show({ board, what, id }: Place) {
  if (board.id !== S.board.id && !showBoard(board.id)) return;
  if (what === 'link') return showLink(id);
  if (what === 'idea') return openPanel({ name: 'capture' });
  go(id);
  centre(id);
}
/** What changes, with a few words around it. */
function Preview({ text, want }: { text: string; want: Wanted }) {
  const all = pieces(text, want);
  const near = (t: string, i: number) => {
    const first = i === 0,
      last = i === all.length - 1;
    if (t.length < 40) return t;
    if (first) return '…' + t.slice(-24);
    return last ? t.slice(0, 36) + '…' : t.slice(0, 20) + '…' + t.slice(-20);
  };
  return all.map((p, i) =>
    p.to === undefined ? (
      near(p.text, i)
    ) : (
      <span key={i}>
        <del>{p.text}</del>
        {p.to && <ins>{p.to}</ins>}
      </span>
    ),
  );
}
