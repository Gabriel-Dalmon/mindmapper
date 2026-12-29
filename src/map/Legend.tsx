import type { CSSProperties } from 'react';
import { hexOf } from '@mindmapper/format';
import { tones } from '../core/tint';
import { setTint } from '../state/moving';
import { useBoard, useUi } from '../state/ui';
import { Button } from '../ui/controls';

/** What the colours mean while cards are coloured by a field. */
export function Legend() {
  const board = useBoard(),
    tint = useUi((s) => s.tint);
  useUi((s) => s.looks); // the theme's colours
  const all = tint ? tones(board, tint) : [],
    named = all.filter((t) => t.color !== 'plain');
  return (
    <div id="legend" hidden={!all.length}>
      <Button aria-label="Stop colouring by field" onClick={() => setTint(null)}>
        ×
      </Button>
      <ul aria-label="What the colours mean">
        {named.map((t) => (
          <li key={t.value} style={{ '--c': hexOf(t.color) } as CSSProperties}>
            {t.value} <small>{t.n}</small>
          </li>
        ))}
        {all.length > named.length && <li>{all.length - named.length} more</li>}
      </ul>
    </div>
  );
}
