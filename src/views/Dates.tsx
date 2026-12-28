import type { ReactNode } from 'react';
import { matches } from '../core/cells';
import { dateFields, timeline, type Moment } from '../core/timeline';
import { untitled } from '../state/actions';
import { useBoard } from '../state/ui';
import { ListRow } from '../ui/controls';
import { closeViews, useView } from './state';

/** The field the blocks are ordered by: the one picked, or else the likeliest. */
export function useDateField() {
  const board = useBoard(),
    picked = useView((s) => s.date),
    all = dateFields(board.blocks);
  return { all, field: all.find((f) => f === picked) ?? all[0] };
}
/** The blocks that have a date, in order of time. */
export function Dates() {
  const board = useBoard(),
    query = useView((s) => s.query),
    { field } = useDateField();
  if (!field)
    return (
      <p className="vnone">
        Give blocks a field with a date and they line up here. Try 2026-05-14, 14 May, May 2026, 1941, 300 BC, 14:30 or
        Day 12.
      </p>
    );
  const { spans, without, next } = timeline(
    board,
    board.blocks.filter((b) => matches(b, query)),
    field,
  );
  const row = (r: Moment): ReactNode => [
    r === next && (
      <li key="today" className="today">
        Today
      </li>
    ),
    <ListRow
      key={r.b.id}
      title={untitled(r.b)}
      sub={[r.text, r.b.kind].filter(Boolean).join(', ')}
      onPick={() => closeViews(r.b.id)}
    />,
  ];
  return (
    <div className="vlist vdates">
      {!spans.length && <p>No block matches.</p>}
      {spans.map((s, i) => (
        <section key={i} aria-label={s.title || undefined}>
          {s.title && <h3>{s.title}</h3>}
          <ul>{s.rows.map(row)}</ul>
        </section>
      ))}
      {without.length > 0 && (
        <details>
          <summary>
            {without.length} without “{field}”
          </summary>
          <ul>
            {without.map((b) => (
              <ListRow key={b.id} title={untitled(b)} sub={b.kind} onPick={() => closeViews(b.id)} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
