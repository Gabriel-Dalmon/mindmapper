import { linkNames } from '../core/chain';
import { patterns } from '../core/projects';
import { linkHints } from '../core/structures';
import { useBoard } from '../state/ui';
import { Chips } from '../ui/controls';

/** Names to pick for a link: those on this board first, then what suits its structure. */
export function LinkNames({ value, onPick }: { value: string; onPick: (name: string) => void }) {
  const board = useBoard(),
    styled = (patterns(board).linkStyles ?? []).map((s) => s.name),
    used = [...new Set([...linkNames(board), ...styled])],
    names = [...used, ...linkHints(board).filter((n) => !used.includes(n))];
  return <Chips label="Link names" items={names} value={value} onPick={onPick} typing />;
}
