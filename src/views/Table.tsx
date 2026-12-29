import { low } from '../core/words';
import { valueOf, type Column } from '../core/cells';
import { find } from '../core/tree';
import type { Block } from '../core/types';
import { untitled } from '../state/messages';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';
import { Cell } from './Cell';
import { closeViews, columns, PAGE, show, useView } from './state';

/** One row per block, one column per field, a page at a time. */
export function Table() {
  const board = useBoard(),
    { order, extra, edit, page } = useView(),
    cols = columns(board, { order, extra, edit }),
    rows = order.map((id) => find(board, id)).filter((b): b is Block => !!b);
  if (!rows.length)
    return <p className="vnone">{board.blocks.length ? 'No block matches.' : 'No blocks yet. Add a row to start.'}</p>;
  return (
    <table>
      <thead>
        <tr>
          {cols.map(([col, name]) => (
            <Head key={low(col)} col={col} name={name} />
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.slice(page * PAGE, (page + 1) * PAGE).map((b) => (
          <tr key={b.id} data-row={b.id}>
            {cols.map(([col, name], i) =>
              i ? (
                <td key={low(col)}>
                  {col === 'links' ? (
                    <span className="vnum">{valueOf(board, b, col)}</span>
                  ) : (
                    <Cell b={b} col={col} label={name} />
                  )}
                </td>
              ) : (
                <th key={col} scope="row">
                  <div>
                    <Button
                      className="vopen"
                      aria-label={`Open card of ${untitled(b)}`}
                      onClick={() => closeViews(b.id)}
                    >
                      ↗
                    </Button>
                    <Cell b={b} col={col} label={name} />
                  </div>
                </th>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
/** Pressing it sorts up, then down, then not at all. */
function Head({ col, name }: { col: Column; name: string }) {
  const on = useView(({ sort }) => (sort && low(sort.col) === low(col) ? sort.dir : 0)),
    sort = () => show({ sort: !on ? { col, dir: 1 } : on > 0 ? { col, dir: -1 } : null });
  return (
    <th scope="col" aria-sort={on ? (on > 0 ? 'ascending' : 'descending') : 'none'}>
      <Button onClick={sort}>{name + (on ? (on > 0 ? ' ↑' : ' ↓') : '')}</Button>
    </th>
  );
}
