import { makeId } from '../core/storage';
import { useState } from 'react';
import { find, nameOf } from '../core/tree';
import { carry, howFor } from '../core/move';
import { insideOf } from '../core/several';
import { boardsIn } from '../core/projects';
import { S } from '../core/store';
import type { Board } from '../core/types';
import { openPanel, plural } from '../state/messages';
import { sendBlocks, useProject } from '../state/projects';
import { useBoard } from '../state/ui';
import { Button, Check, ListRow, Row } from '../ui/controls';
import { useBoards } from '../state/stored';
import { Sheet } from './Sheet';

const named = (ids: string[], from: Board): Board => ({
  id: makeId(),
  updated: 0,
  name: ids.length > 1 ? 'New board' : nameOf(from, ids[0]),
  structure: from.structure,
  detail: from.detail,
  blocks: [],
  links: [],
  inbox: [],
});
/** Sends blocks to another board, those of the same project first. */
export function MoveOut({ ids }: { ids: string[] }) {
  const board = useBoard(),
    home = useProject(),
    others = useBoards().filter((b) => b.id !== board.id),
    [stay, setStay] = useState(true);
  if (!ids.every((id) => find(board, id))) return null;
  const near = home ? boardsIn(home, others) : [],
    far = others.filter((b) => !near.includes(b)),
    many = ids.length > 1,
    it = many ? 'them' : 'it',
    inside = insideOf(board, ids).size - ids.length,
    how = howFor(board, ids, true, stay),
    lost = carry(board, ids, named(ids, board), { ...how, contents: false }).lost;
  const rows = (list: Board[]) => (
    <ul>
      {list.map((b) => (
        <ListRow
          key={b.id}
          title={b.name}
          sub={plural(b.blocks.length, 'block')}
          onPick={() => sendBlocks(ids, b, howFor(board, ids, false, stay))}
        />
      ))}
    </ul>
  );
  return (
    <Sheet title="Move to another board">
      <p>
        {many ? plural(ids.length, 'block') : nameOf(board, ids[0])}
        {inside ? ` and ${plural(inside, many ? 'other' : 'block')} inside ${it}` : ''}. Shortcuts to {it} will follow.
      </p>
      <Check id="f-stay" checked={stay} onPick={setStay}>
        {many ? 'Leave shortcuts here' : 'Leave a shortcut here'}
        <small>
          {stay
            ? many
              ? 'The blocks stay, with their links and shortcuts to the new place.'
              : 'This block stays, with its links and a shortcut to the new place.'
            : lost
              ? `${plural(lost, 'link')} to the rest of this board will be removed.`
              : 'Nothing stays here.'}
        </small>
      </Check>
      <Row>
        <Button look="fill" onClick={() => sendBlocks(ids, named(ids, S.board), how, true)}>
          New board
        </Button>
        <Button onClick={() => openPanel(many ? { name: 'several' } : { name: 'block', id: ids[0] })}>Back</Button>
      </Row>
      {how.contents && <p>The new board gets this block’s name and contents. Its note and fields stay here.</p>}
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
