import { useState } from 'react';
import { find, pathOf } from '@mindmapper/format';
import { inOrder, readPlan, savePlan, type Plan } from '../core/present';
import { plural, untitled } from '../state/messages';
import { startShow } from '../state/walking';
import { useBoard } from '../state/ui';
import { Button, Check, Row } from '../ui/controls';
import { Sheet } from './Sheet';

/** Chooses what to show and in which order. Hidden notes are here to read beforehand; they are never shown. */
export function Present() {
  const board = useBoard(),
    [, again] = useState(0),
    plan = readPlan(board),
    on = plan.order.filter((id) => !plan.off.includes(id));
  const set = (patch: Partial<Plan>) => {
    savePlan(board.id, { ...plan, ...patch });
    again((n) => n + 1);
  };
  const shift = (i: number, d: 1 | -1) => {
    const order = [...plan.order];
    order.splice(i + d, 0, ...order.splice(i, 1));
    set({ order });
  };
  return (
    <Sheet title="Present">
      <p>One block at a time, full screen. Hidden notes only show in this list.</p>
      <Row>
        <Button look="fill" disabled={!on.length} onClick={() => startShow()}>
          Present {plural(on.length, 'block')}
        </Button>
        <Button onClick={() => set({ off: on.length ? plan.order : [] })}>
          {on.length ? 'Untick all' : 'Tick all'}
        </Button>
        <Button onClick={() => set({ order: inOrder(board).map((b) => b.id) })}>Board order</Button>
      </Row>
      <ol className="plan">
        {plan.order.map((id, i) => {
          const b = find(board, id)!,
            path = pathOf(board, b),
            shown = !plan.off.includes(id);
          return (
            <li key={id}>
              <Check
                id={'f-show-' + id}
                checked={shown}
                onPick={(yes) => set({ off: yes ? plan.off.filter((x) => x !== id) : [...plan.off, id] })}
              >
                {untitled(b)}
                {path && <small>in {path}</small>}
                {b.detail && <small className="own">{b.detail}</small>}
              </Check>
              <Button look="act" aria-label={`Move ${untitled(b)} up`} disabled={!i} onClick={() => shift(i, -1)}>
                ↑
              </Button>
              <Button
                look="act"
                aria-label={`Move ${untitled(b)} down`}
                disabled={i === plan.order.length - 1}
                onClick={() => shift(i, 1)}
              >
                ↓
              </Button>
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
