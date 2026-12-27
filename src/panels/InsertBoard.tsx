import { useMemo } from 'react';
import { list, S } from '../core/store';
import { insertBoard } from '../state/actions';
import { ListRow } from '../ui/controls';
import { Sheet } from './Sheet';

/** Picks a saved board to copy in as a subgraph: into a block, or as a new one. */
export function InsertBoard({ into }: { into: string | null }) {
  const all = useMemo(() => list().filter((b) => b.id !== S.board.id && b.blocks.length), []);
  return (
    <Sheet title="Put a board inside">
      <p>
        {all.length
          ? 'The board is copied in as a subgraph. The original stays as it is.'
          : 'There is no other board with blocks yet. Make one from the Boards menu, then come back.'}
      </p>
      <ul>
        {all.map((b) => (
          <ListRow
            key={b.id}
            title={b.name}
            sub={`${b.blocks.length} blocks, ${b.links.length} links`}
            onPick={() => insertBoard(b, into)}
          />
        ))}
      </ul>
    </Sheet>
  );
}
