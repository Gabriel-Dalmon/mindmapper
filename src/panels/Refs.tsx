import { useEffect, useRef, useState } from 'react';
import { find, must } from '../core/tree';
import { reflow } from '../core/spacing';
import { keyOf, pointersTo, setRefs, targetOf, titleOf, whereabouts } from '../core/refs';
import { change } from '../core/store';
import type { Board, Ref } from '../core/types';
import { openPanel, plural, untitled } from '../state/messages';
import { visit } from '../state/moving';
import { useReach } from '../state/refs';
import { useBoard } from '../state/ui';
import { Button, ListRow, Row, TextInput } from '../ui/controls';
import { Results } from './Search';
import { useBoards } from '../state/stored';
import { Sheet } from './Sheet';

const edit = (id: string, refs: (old: Ref[]) => Ref[]) =>
  change((b) => {
    const it = must(b, id);
    setRefs(it, refs(it.refs ?? []));
    reflow(b, id); // the first ref brings its mark, which makes the card taller
  });

/** The part of a block's card about other places: what it points to, and what points to it. `show` brings it into view. */
export function Refs({ id, show }: { id: string; show?: boolean }) {
  const board = useBoard(),
    refs = find(board, id)?.refs ?? [],
    boards = useReach(refs, true),
    title = useRef<HTMLHeadingElement>(null);
  // not in a layout effect: the panel gets its height, and so its scrolling, after its contents
  useEffect(() => {
    if (show) title.current!.scrollIntoView({ block: 'center' });
  }, [show]);
  const line = (r: Ref) => {
    const to = targetOf(boards, r);
    return (
      <ListRow
        key={keyOf(r)}
        title={to ? (to.b ? untitled(to.b) : to.board.name) : r.title}
        sub={to ? whereabouts(board.id, to.board, to.b) : 'Not found. It may have been deleted.'}
        off={!to}
        onPick={() => visit(r)}
      >
        <Button
          look="act"
          aria-label={`Remove shortcut to ${r.title}`}
          onClick={() => edit(id, (old) => old.filter((o) => keyOf(o) !== keyOf(r)))}
        >
          Remove
        </Button>
      </ListRow>
    );
  };
  return (
    <>
      <h3 ref={title}>Shortcuts</h3>
      {refs.length ? <ul>{refs.map(line)}</ul> : <p>To another board, or a block on any board.</p>}
      <Row>
        <Button onClick={() => openPanel({ name: 'point', id })}>Add shortcut…</Button>
      </Row>
      <Pointers boards={boards} block={id} />
    </>
  );
}
/** Blocks on any board that point to a block of the open board, or to the board itself. */
function Pointers({ boards, block }: { boards: Board[]; block?: string }) {
  const here = useBoard().id,
    from = pointersTo(boards, { board: here, block });
  if (!from.length) return null;
  const list = (
    <ul>
      {from.map(({ board, b }) => (
        <ListRow
          key={board.id + b.id}
          title={untitled(b)}
          sub={whereabouts(here, board, b)}
          onPick={() => visit({ board: board.id, block: b.id }, false)}
        />
      ))}
    </ul>
  );
  if (block)
    return (
      <>
        <h3>Shortcuts to here</h3>
        {list}
      </>
    );
  return (
    <details className="pointed">
      <summary>{plural(from.length, 'shortcut')} to this board</summary>
      {list}
    </details>
  );
}
/** What points to the open board as a whole. Shows nothing when nothing does. */
export const BoardPointers = () => <Pointers boards={useReach(undefined, true)} />;

/** Picks what a block points to: a board, or a block found by searching all of them. */
export function PointTo({ id }: { id: string }) {
  const [query, setQuery] = useState(''),
    here = useBoard().id,
    others = useBoards().filter((b) => b.id !== here);
  const pick = (board: Board, block?: string) => {
    edit(id, (old) => [...old, { board: board.id, block, title: titleOf(board, block)! }]);
    openPanel({ name: 'block', id, refs: true });
  };
  return (
    <Sheet title="Add shortcut">
      <TextInput
        id="f-target"
        type="search"
        value={query}
        placeholder="Find a board or a block"
        aria-label="Find a board or a block"
        enterKeyHint="search"
        onText={setQuery}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {query.trim() ? (
        <Results query={query} pick={{ id, onPick: pick }} />
      ) : (
        <>
          <p>{others.length ? 'Pick a board, or search for a block.' : 'Search for a block.'}</p>
          <ul>
            {others.map((b) => (
              <ListRow key={b.id} title={b.name} sub={plural(b.blocks.length, 'block')} onPick={() => pick(b)} />
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
