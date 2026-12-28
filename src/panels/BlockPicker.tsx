import { useState } from 'react';
import { matches } from '../core/cells';
import { pathOf } from '../core/layout';
import type { Block } from '../core/types';
import { untitled } from '../state/actions';
import { useBoard } from '../state/ui';
import { ListRow, TextInput } from '../ui/controls';

const FEW = 30;
/** Picks a block of the open board. Those of the kind `near` come first. */
export function BlockPicker({ but, near, onPick }: { but: string[]; near?: string; onPick: (b: Block) => void }) {
  const board = useBoard(),
    [query, setQuery] = useState(''),
    like = (b: Block) => +(!!near && b.kind.toLowerCase() === near.toLowerCase()),
    found = board.blocks.filter((b) => !but.includes(b.id) && matches(b, query)).sort((a, b) => like(b) - like(a));
  return (
    <>
      <TextInput
        id="f-pick"
        type="search"
        value={query}
        placeholder="Find a block"
        aria-label="Find a block"
        enterKeyHint="search"
        onText={setQuery}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {!found.length && <p>{query ? 'No block matches.' : 'There is no other block on this board.'}</p>}
      <ul>
        {found.slice(0, FEW).map((b) => {
          const path = pathOf(board, b);
          return (
            <ListRow
              key={b.id}
              title={untitled(b)}
              sub={[b.kind, path && 'in ' + path].filter(Boolean).join(', ')}
              onPick={() => onPick(b)}
            />
          );
        })}
      </ul>
      {found.length > FEW && <p>{found.length - FEW} more. Type a name to narrow it down.</p>}
    </>
  );
}
