import { ignored, accept, ignore, suggestions, unaccept, unignore, type Suggestion } from '../core/mentions';
import { projectOf, boardsIn, project } from '../core/projects';
import { openPanel, toast, untitled } from '../state/messages';
import { visit } from '../state/moving';
import { useBoard } from '../state/ui';
import { Button, ListRow, Row } from '../ui/controls';
import { useBoards, useStored } from '../state/stored';
import { Sheet } from './Sheet';

const after = (ok: boolean, said: string, back: () => unknown) => {
  if (!ok) return toast('This browser is out of storage, so nothing was saved.');
  toast(said, 'Undo', back);
};
const Answers = ({ s }: { s: Suggestion }) => (
  <>
    <Button
      look="act"
      aria-label={`Add shortcut to ${untitled(s.to.b)}`}
      onClick={() => after(accept(s), `Shortcut to ${untitled(s.to.b)} added`, () => unaccept(s))}
    >
      Point
    </Button>
    <Button
      look="act"
      aria-label={`Ignore ${untitled(s.to.b)}`}
      onClick={() => after(ignore(s.key), 'Ignored', () => unignore(s.key))}
    >
      Ignore
    </Button>
  </>
);
/** In a block's card: what its own text names. */
export function Named({ id }: { id: string }) {
  useStored(ignored);
  const board = useBoard(),
    home = projectOf(board.id),
    others = useBoards().filter((b) => b.id !== board.id && home?.boards.some((m) => m.id === b.id)),
    all = suggestions([board, ...others], { board: board.id, block: id }).slice(0, 5);
  if (!all.length) return null;
  return (
    <>
      <h3>Suggested shortcuts</h3>
      <ul>
        {all.map((s) => (
          <ListRow
            key={s.key}
            title={untitled(s.to.b)}
            sub={s.to.board.id === board.id ? 'This board' : s.to.board.name}
            onPick={() => visit({ board: s.to.board.id, block: s.to.b.id }, false)}
          >
            <Answers s={s} />
          </ListRow>
        ))}
      </ul>
    </>
  );
}
/** All over a project. */
export function Suggested({ id }: { id: string }) {
  useStored(ignored);
  const all = useBoards(),
    p = project(id),
    found = p ? suggestions(boardsIn(p, all)) : [];
  if (!p) return null;
  return (
    <Sheet title="Suggested shortcuts">
      <p>
        {found.length
          ? 'These blocks are mentioned by name in another block.'
          : 'No suggestions. Blocks show up here when another block mentions them by name.'}
      </p>
      <ul>
        {found.slice(0, 60).map((s) => (
          <ListRow
            key={s.key}
            title={`${untitled(s.from.b)} → ${untitled(s.to.b)}`}
            sub={s.from.board === s.to.board ? s.from.board.name : `${s.from.board.name} to ${s.to.board.name}`}
            onPick={() => visit({ board: s.from.board.id, block: s.from.b.id }, false)}
          >
            <Answers s={s} />
          </ListRow>
        ))}
      </ul>
      {found.length > 60 && <p>{found.length - 60} more once these are answered.</p>}
      <Row>
        <Button onClick={() => openPanel({ name: 'project', id })}>Back</Button>
      </Row>
    </Sheet>
  );
}
