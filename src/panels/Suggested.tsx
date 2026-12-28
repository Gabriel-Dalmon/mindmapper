import { useMemo } from 'react';
import { accept, ignore, suggestions, unaccept, unignore, type Suggestion } from '../core/mentions';
import { boardsIn, project } from '../core/projects';
import { boardsChanged, openPanel, toast, untitled, visit } from '../state/actions';
import { near } from '../state/refs';
import { useBoard, useUi } from '../state/ui';
import { Button, ListRow, Row } from '../ui/controls';
import { useBoards } from './Search';
import { Sheet } from './Sheet';

const after = (ok: boolean, said: string, back: () => unknown) => {
  boardsChanged();
  if (!ok) return toast('There is not enough storage in this browser, so that was not saved.');
  toast(said, 'Undo', () => {
    back();
    boardsChanged();
  });
};
const Answers = ({ s }: { s: Suggestion }) => (
  <>
    <Button
      look="act"
      aria-label={`Point to ${untitled(s.to.b)}`}
      onClick={() => after(accept(s), `${untitled(s.from.b)} points to ${untitled(s.to.b)}`, () => unaccept(s))}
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
  const board = useBoard(),
    changed = useUi((s) => s.boards),
    others = useMemo(() => near(true), [board.id, changed]), // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
    all = suggestions([board, ...others], { board: board.id, block: id }).slice(0, 5);
  if (!all.length) return null;
  return (
    <>
      <h3>Named here</h3>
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
  const all = useBoards(),
    p = project(id),
    found = p ? suggestions(boardsIn(p, all)) : [];
  if (!p) return null;
  return (
    <Sheet title="Suggested links">
      <p>
        {found.length
          ? 'Blocks whose name stands in the note or a field of another. Point makes the one lead to the other.'
          : 'Nothing to suggest. A block shows up here when its name stands in the note or a field of another block that does not point to it yet.'}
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
