import type { CSSProperties } from 'react';
import { areaOf } from '../core/spacing';
import { find } from '../core/tree';
import { hexOf } from '../core/palette';
import { pathThrough, shapePath } from '../core/shape';
import type { Board, RectMap } from '../core/types';
import { holds, type Corner } from '../state/shape';
import type { Shaping } from '../state/ui';

const put = (x: number, y: number) => ({ transform: `translate(${x}px,${y}px)` });
/** The shape being drawn, with what a finger can take hold of. Gestures find it by place, so nothing here is pressed itself. */
export function ShapeEditor({ shaping: s }: { shaping: Shaping }) {
  const all = holds(s),
    dot = s.at === null ? undefined : s.dots[s.at];
  return (
    <div id="shaping" style={{ '--c': hexOf(s.color) } as CSSProperties}>
      <svg className="lines" aria-hidden="true">
        <path
          className={s.link ? '' : s.placing ? 'drawn open' : 'drawn'}
          d={pathThrough(s.dots, !s.placing && !s.link)}
        />
        {dot &&
          all
            .filter((h) => h.what === 'in' || h.what === 'out')
            .map((h) => <path key={h.what} className="pull" d={`M${dot.x} ${dot.y}L${h.p.x} ${h.p.y}`} />)}
      </svg>
      {all.map((h) => (
        <i
          key={h.what + h.i}
          className={[
            'dot',
            h.what,
            h.what === 'dot' && h.i === s.at && 'on',
            h.what === 'dot' && s.placing && !h.i && s.dots.length > 2 && 'first',
            h.what === 'dot' && s.dots[h.i].soft && 'soft',
          ]
            .filter(Boolean)
            .join(' ')}
          style={put(h.p.x, h.p.y)}
        />
      ))}
    </div>
  );
}

const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];
/** Inside a subgraph: the shape of its block, faintly, with corners to scale it by. */
export function Bounds({
  board,
  root,
  map,
  still,
}: {
  board: Board;
  root: string | null;
  map: RectMap;
  still: boolean;
}) {
  const b = find(board, root),
    at = areaOf(board, root, map);
  if (!b?.shape || !at) return null;
  return (
    <div id="bounds" style={{ '--c': hexOf(b.color) } as CSSProperties}>
      <svg className="lines" aria-hidden="true">
        <path d={shapePath(b.shape, at.w, at.h, at.x, at.y)} />
      </svg>
      {!still &&
        CORNERS.map((c) => (
          <i
            key={c}
            data-corner={c}
            className={c}
            style={put(at.x + (c.endsWith('e') ? at.w : 0), at.y + (c.startsWith('s') ? at.h : 0))}
          />
        ))}
    </div>
  );
}
