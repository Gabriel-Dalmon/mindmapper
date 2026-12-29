import { useState, type CSSProperties } from 'react';
import { COLORS, hexOf } from '@mindmapper/format';
import { patterns } from '../core/projects';
import { keepStep } from '../core/store';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';
import { ColorPicker } from './ColorPicker';

/** The colours to choose from: the named ones, those mixed for this board, and a picker. */
export function Swatches({
  id,
  value,
  onPick,
  plain,
  label = 'Colour',
  none,
}: {
  /** Whose colour it is, so that quick changes undo as one. */
  id: string;
  value: string;
  onPick: (color: string, key: string) => void;
  /** What no colour looks like, where that is not the plain one of cards. */
  plain?: string;
  label?: string;
  /** Offers to say nothing about the colour. */
  none?: { label: string; onPick: () => void };
}) {
  const board = useBoard(),
    theme = patterns(board),
    [mixing, setMixing] = useState<string[] | null>(null),
    custom = [
      ...new Set(
        [{ color: value }, ...board.blocks, ...board.links, ...(theme.kinds ?? []), ...(theme.linkStyles ?? [])]
          .map((x) => x.color ?? '')
          .filter((c) => c.startsWith('#')),
      ),
    ].slice(0, 13);
  // While mixing, the swatches stay as they were: a new one could push the picker away under the finger.
  const swatches = mixing ?? custom;
  const set = (c: string, key: string) => {
    keepStep(key); // a whole drag in the picker undoes in one step, however long it takes
    onPick(c, key);
  };
  const swatch = (c: string) => (
    <Button
      key={c}
      aria-label={c}
      aria-pressed={value === c}
      style={{ '--c': (c === 'plain' && plain) || hexOf(c) } as CSSProperties}
      onClick={() => set(c, 'color' + id)}
    />
  );
  return (
    <>
      <div className="row sw" role="group" aria-label={label}>
        {none && <Button className="unset" aria-label={none.label} aria-pressed={!value} onClick={none.onPick} />}
        {COLORS.map(swatch)}
        <Button
          className="pick"
          aria-label="Custom colour"
          aria-expanded={!!mixing}
          onClick={() => setMixing(mixing ? null : custom)}
        />
        {swatches.map(swatch)}
      </div>
      {mixing && <ColorPicker value={hexOf(value)} onPick={(c) => set(c, 'mix' + id)} />}
    </>
  );
}
