import { BORDERS, sameBorder } from '../core/border';
import type { Border } from '../core/types';
import { Segmented, Slider } from '../ui/controls';
import { LINE } from './LinkStyle';
import { Swatches } from './Swatches';

const NONE: Border = { width: 0 };
/** The border of a block or of a kind. `usual` is what holds when nothing is said here. */
export function BorderField(p: {
  id: string;
  value?: Border;
  usual?: Border;
  onPick: (border: Border | undefined, key: string) => void;
}) {
  const now = p.value ?? p.usual ?? NONE,
    set = (patch: Partial<Border>, key = 'border' + p.id) => {
      const next = { ...now, ...patch };
      if (next.line === 'solid') delete next.line;
      if (!next.color || next.color === 'plain') delete next.color;
      p.onPick(sameBorder(next.width ? next : NONE, p.usual ?? NONE) ? undefined : next, key);
    };
  return (
    <>
      <Slider label="Border" steps={BORDERS} value={now.width} onPick={(width) => set({ width })} />
      {now.width > 0 && (
        <>
          <Segmented label="Border line" options={LINE} value={now.line ?? 'solid'} onPick={(line) => set({ line })} />
          <Swatches
            id={'border' + p.id}
            label="Border colour"
            value={now.color ?? 'plain'}
            plain="var(--ink)"
            onPick={(color, key) => set({ color }, key)}
          />
        </>
      )}
    </>
  );
}
