import { memo, type CSSProperties } from 'react';
import { dashOf } from '../core/links';
import { hexOf } from '../core/palette';
import type { Edge, Link } from '../core/types';
import { grips } from '../state/links';

/** on: part of the selection. dim: something else is selected. */
export type Tone = '' | 'on' | 'dim';
interface Props {
  id: string;
  tone: Tone;
}
type Line = Pick<Edge, 'd' | 'tip'> & Pick<Link, 'color' | 'width' | 'line'>;
/** The line, with a wide invisible one over it to tap. */
export const LinkLine = memo(({ id, tone, d, tip, color, width, line }: Props & Line & { looks?: number }) => {
  const look = { '--l': color && hexOf(color), '--w': width && width + 'px' } as CSSProperties,
    is = 'l' + (color ? ' own' : '') + (width ? ' wide' : ''),
    dash = dashOf(line, width ?? 3);
  return (
    <g className={tone} style={look}>
      <path className={is} data-link={id} d={dash ? d : d + tip} strokeDasharray={dash} />
      {dash && tip && <path className={is} data-link={id} d={tip} />}
      <path className="hit" data-link={id} d={d + tip} />
    </g>
  );
});
export const LinkLabel = memo(({ id, tone, x, y, text }: Props & { x: number; y: number; text: string }) => (
  <div data-link={id} className={'lab ' + tone} style={{ transform: `translate(${x}px,${y}px) translate(-50%,-50%)` }}>
    {text}
  </div>
));
/** What to take hold of on the selected link: its ends, its bends, and between those where a new one can be pulled out. */
export const LinkGrips = ({ edge }: { edge: Edge }) => (
  <div id="grips">
    {grips(edge).map(({ what, i, p }) => (
      <i
        key={what + i}
        className={'dot ' + { end: 'soft on', via: 'soft', mid: 'side', all: '' }[what]}
        style={{ transform: `translate(${p.x}px,${p.y}px)` }}
      />
    ))}
  </div>
);
