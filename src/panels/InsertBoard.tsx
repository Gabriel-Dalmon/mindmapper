import { useMemo } from 'react';
import { list, S } from '../core/store';
import { insertBoard } from '../state/actions';
import { ListRow } from '../ui/controls';
import { Sheet } from './Sheet';

/** Picks a saved board to copy in as a subgraph: into a block, or as a new one. */
export function InsertBoard({ into }: { into: string | null }) {
  const all = useMemo(() => list().filter((b) => b.id !== S.board.id && b.blocks.length), []);
  return (
    <Sheet title="Insert a board">
      <p>{all.length ? 'Adds a copy as a subgraph.' : 'No other board has blocks yet.'}</p>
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
