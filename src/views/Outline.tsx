import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { matches } from '../core/cells';
import { kidsOf, pathOf } from '../core/layout';
import { shownFields } from '../core/totals';
import type { Block } from '../core/types';
import { untitled } from '../state/actions';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';
import { Cell } from './Cell';
import { addBelow, beside, closeViews, indent, openMenu, outdent, shift, toggle, useView } from './state';

/** Every block as an indented list. Searching shows the matches only, without their levels. */
export function Outline() {
  const board = useBoard(),
    { query, folded, menu } = useView(),
    s = query.trim(),
    rows: ReactElement[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const b of kidsOf(board, parent)) {
      if (!s || matches(b, s)) {
        rows.push(<Line key={b.id} b={b} depth={s ? 0 : depth} />);
        if (menu === b.id) rows.push(<Actions key={b.id + ' actions'} b={b} />);
      }
      if (s || !folded.has(b.id)) walk(b.id, depth + 1);
    }
  };
  walk(null, 0);
  return (
    <div className="vlist" role="list">
      {rows.length ? rows : <p>{s ? 'No block matches.' : 'No blocks yet. Add one, then press Enter for the next.'}</p>}
    </div>
  );
}
function Line({ b, depth }: { b: Block; depth: number }) {
  const board = useBoard(),
    shut = useView((v) => v.folded.has(b.id)),
    searching = useView((v) => !!v.query.trim()),
    open = useView((v) => v.menu === b.id),
    kids = kidsOf(board, b.id).length,
    path = searching && pathOf(board, b);
  const about = [
    b.kind,
    b.graph && 'subgraph',
    shut && `${kids} inside`,
    path && 'in ' + path,
    ...shownFields(board, b)
      .filter((f) => f.value)
      .map((f) => `${f.name}: ${f.value}`),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <div className="vrow" role="listitem" data-row={b.id} style={{ '--d': Math.min(depth, 8) } as CSSProperties}>
      {kids && !searching ? (
        <Button
          className="vfold"
          aria-expanded={!shut}
          aria-label={`${shut ? 'Unfold' : 'Fold'} ${untitled(b)}`}
          onClick={() => toggle(b.id)}
        >
          {shut ? '▸' : '▾'}
        </Button>
      ) : (
        <span className="vfold" aria-hidden="true">
          •
        </span>
      )}
      <div className="vmain">
        <Cell b={b} col="title" label="Name" />
        {about && <small>{about}</small>}
      </div>
      <Button
        className="vmore"
        aria-label={`Actions for ${untitled(b)}`}
        aria-expanded={open}
        onClick={() => openMenu(b.id)}
      >
        ⋯
      </Button>
    </div>
  );
}
function Actions({ b: { id, parent } }: { b: Block }) {
  const board = useBoard(),
    el = useRef<HTMLDivElement>(null),
    first = !beside(board, id, -1);
  useEffect(() => {
    el.current!.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <div className="vacts" role="group" aria-label="Actions" ref={el}>
      <Button onClick={() => closeViews(id)}>Open card</Button>
      <Button aria-label="Move up" disabled={first} onClick={() => shift(id, -1)}>
        ↑
      </Button>
      <Button aria-label="Move down" disabled={!beside(board, id, 1)} onClick={() => shift(id, 1)}>
        ↓
      </Button>
      <Button aria-label="Move out one level" disabled={!parent} onClick={() => outdent(id)}>
        ⇤ Out
      </Button>
      <Button aria-label="Move inside the block above" disabled={first} onClick={() => indent(id)}>
        ⇥ In
      </Button>
      <Button onClick={() => addBelow(id)}>Add below</Button>
    </div>
  );
}
