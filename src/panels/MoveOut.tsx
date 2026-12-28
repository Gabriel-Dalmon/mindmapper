import { useState } from 'react';
import { find, nameOf, within } from '../core/layout';
import { carry, howFor } from '../core/move';
import { boardsIn } from '../core/projects';
import { makeId, S } from '../core/store';
import type { Board } from '../core/types';
import { openPanel, plural } from '../state/actions';
import { sendBlock, useProject } from '../state/projects';
import { useBoard } from '../state/ui';
import { Button, Check, ListRow, Row } from '../ui/controls';
import { useBoards } from './Search';
import { Sheet } from './Sheet';

const named = (id: string, from: Board): Board => ({
  id: makeId(),
  updated: 0,
  name: nameOf(from, id),
  structure: from.structure,
  detail: from.detail,
  blocks: [],
  links: [],
  inbox: [],
});
/** Sends a block to another board, those of the same project first. */
export function MoveOut({ id }: { id: string }) {
  const board = useBoard(),
    home = useProject(),
    others = useBoards().filter((b) => b.id !== board.id),
    [stay, setStay] = useState(true);
  if (!find(board, id)) return null;
  const near = home ? boardsIn(home, others) : [],
    far = others.filter((b) => !near.includes(b)),
    inside = board.blocks.filter((b) => within(board, b.id, id)).length - 1,
    how = howFor(board, id, true, stay),
    lost = carry(board, id, named(id, board), { ...how, contents: false }).lost;
  const rows = (list: Board[]) => (
    <ul>
      {list.map((b) => (
        <ListRow
          key={b.id}
          title={b.name}
          sub={plural(b.blocks.length, 'block')}
          onPick={() => sendBlock(id, b, howFor(board, id, false, stay))}
        />
      ))}
    </ul>
  );
  return (
    <Sheet title="Move to another board">
      <p>
        {nameOf(board, id)}
        {inside ? ` and ${plural(inside, 'block')} inside it` : ''}. Blocks that point here will point to the new place.
      </p>
      <Check id="f-stay" checked={stay} onPick={setStay}>
        Leave a pointer here
        <small>
          {stay
            ? 'A block with this name stays, keeps its links and leads to the new place.'
            : lost
              ? `Nothing stays. ${plural(lost, 'link')} to the rest of this board will be removed.`
              : 'Nothing stays on this board.'}
        </small>
      </Check>
      <Row>
        <Button look="fill" onClick={() => sendBlock(id, named(id, S.board), how, true)}>
          To a new board
        </Button>
        <Button onClick={() => openPanel({ name: 'block', id })}>Back</Button>
      </Row>
      {how.contents && (
        <p>A new board is named after this block and gets what is inside it. Its note and fields stay here.</p>
      )}
      {near.length > 0 && (
        <>
          <h3>{home!.name}</h3>
          {rows(near)}
        </>
      )}
      {far.length > 0 && (
        <>
          <h3>{near.length ? 'Other boards' : 'Your boards'}</h3>
          {rows(far)}
        </>
      )}
    </Sheet>
  );
}
