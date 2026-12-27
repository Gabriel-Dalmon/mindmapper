import { memo } from 'react';
import type { Edge } from '../core/types';

/** on: part of the selection. dim: something else is selected. */
export type Tone = '' | 'on' | 'dim';
interface Props {
  id: string;
  tone: Tone;
}
/** The line, with a wide invisible one over it to tap. */
export const LinkLine = memo(({ id, tone, d }: Props & Pick<Edge, 'd'>) => (
  <g className={tone}>
    <path className="l" data-link={id} d={d} />
    <path className="hit" data-link={id} d={d} />
  </g>
));
export const LinkLabel = memo(({ id, tone, x, y, text }: Props & { x: number; y: number; text: string }) => (
  <div data-link={id} className={'lab ' + tone} style={{ transform: `translate(${x}px,${y}px) translate(-50%,-50%)` }}>
    {text}
  </div>
));
