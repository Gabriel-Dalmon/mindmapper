import { low } from '../core/words';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { allRows, kindsOf, listColumns, type Row } from '../core/blocklist';
import { textOf, type Column } from '../core/cells';
import type { Project } from '../core/types';
import { ToastBar } from '../map/Tools';
import { useBoards } from '../state/stored';
import { openPanel, plural, untitled } from '../state/messages';
import { Button, TextInput } from '../ui/controls';
import {
  addColumn,
  askColumn,
  closeList,
  endCell,
  openCard,
  showRows,
  startCell,
  stepCell,
  turnTo,
  typeText,
  undoCell,
  useList,
  type Editing,
} from './list';
import { NewColumn } from './NewColumn';
import { ProjectPages } from './ProjectPages';
import { PAGE } from './state';

/** Every block of a project: one row each, whichever board it is on, and one column per field. */
export function BlockList({ p }: { p: Project }) {
  const boards = useBoards(),
    // one by one, so that typing draws only its own cell again
    query = useList((s) => s.query),
    kind = useList((s) => s.kind),
    order = useList((s) => s.order),
    page = useList((s) => s.page),
    edit = useList((s) => s.edit),
    steps = useList((s) => s.steps),
    tops = useList((s) => s.tops),
    extra = useList((s) => s.extra),
    adding = useList((s) => s.adding),
    body = useRef<HTMLDivElement>(null),
    all = allRows(p, boards),
    kinds = kindsOf(all),
    by = new Map(all.map((r) => [r.key, r])),
    rows = order.map((k) => by.get(k)).filter((r) => r !== undefined),
    cols = listColumns(p, rows, kind, [...extra, ...(edit?.col.startsWith('f:') ? [edit.col.slice(2)] : [])]);
  useLayoutEffect(() => {
    body.current!.scrollTo(0, 0);
  }, [tops]);
  useEffect(() => {
    // a phone may close a page in the background without another word
    const leave = () => document.hidden && endCell();
    document.addEventListener('visibilitychange', leave);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      endCell();
    };
  }, []);
  const pages = Math.ceil(rows.length / PAGE);
  return (
    <>
      <div className="vtop">
        <h1>{p.name}</h1>
        <Button disabled={!steps.length && !edit} onClick={undoCell}>
          Undo
        </Button>
        <Button look="fill" onClick={closeList}>
          Map
        </Button>
      </div>
      <div className="vtools">
        <TextInput
          id="f-list"
          type="search"
          value={query}
          placeholder="Search names, kinds, notes, fields"
          aria-label="Search"
          onText={(query) => showRows({ query })}
        />
        <ProjectPages p={p} page="blocks" />
        {adding ? (
          <NewColumn onAdd={(t) => addColumn(t, cols)} />
        ) : (
          <div className="row chips" role="group" aria-label="Kind">
            <Button onClick={() => askColumn(true)}>+ Field</Button>
            {[null, ...kinds].map((k) => (
              <Button key={k ?? ''} aria-pressed={low(k) === low(kind)} onClick={() => showRows({ kind: k })}>
                {k ?? 'All kinds'}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="vbody table" ref={body}>
        {rows.length ? (
          <table>
            <thead>
              <tr>
                {cols.map(([col, name]) => (
                  <Head key={low(col)} col={col} name={name} />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * PAGE, (page + 1) * PAGE).map((r) => (
                <Line key={r.key} r={r} cols={cols} />
              ))}
            </tbody>
          </table>
        ) : (
          <p className="vnone">{all.length ? 'No block matches.' : 'The boards of this project have no blocks yet.'}</p>
        )}
        <input id="v-keep" tabIndex={-1} aria-hidden="true" />
      </div>
      <div className="vfoot">
        <Button
          look="fill"
          onClick={() => {
            endCell();
            openPanel({ name: 'addRow', id: p.id });
          }}
        >
          Add block
        </Button>
        <Button
          disabled={!rows.length}
          onClick={() => {
            endCell();
            openPanel({ name: 'exportBlocks', id: p.id });
          }}
        >
          Export list
        </Button>
        {pages > 1 ? (
          <div className="vpage">
            <Button aria-label="Previous rows" disabled={!page} onClick={() => turnTo(page - 1)}>
              ←
            </Button>
            <span>{`${page * PAGE + 1}–${Math.min(rows.length, (page + 1) * PAGE)} of ${rows.length}`}</span>
            <Button aria-label="Next rows" disabled={page + 1 >= pages} onClick={() => turnTo(page + 1)}>
              →
            </Button>
          </div>
        ) : (
          <span className="vcount">{plural(rows.length, 'block')}</span>
        )}
      </div>
      <ToastBar />
    </>
  );
}
/** Pressing it sorts up, then down, then by board again. */
function Head({ col, name }: { col: Column; name: string }) {
  const on = useList(({ sort }) => (sort && low(sort.col) === low(col) ? sort.dir : 0));
  return (
    <th scope="col" aria-sort={on ? (on > 0 ? 'ascending' : 'descending') : 'none'}>
      <Button onClick={() => showRows({ sort: !on ? { col, dir: 1 } : on > 0 ? { col, dir: -1 } : null })}>
        {name + (on ? (on > 0 ? ' ↑' : ' ↓') : '')}
      </Button>
    </th>
  );
}
function Line({ r, cols }: { r: Row; cols: [Column, string][] }) {
  const names = cols.map((c) => c[0]);
  return (
    <tr data-row={r.key}>
      {cols.map(([col, name], i) => {
        const cell = <Cell r={r} col={col} label={name} cols={names} />;
        if (i) return <td key={low(col)}>{cell}</td>;
        return (
          <th key={col} scope="row">
            <div>
              <Button
                className="vopen"
                aria-label={`Open card of ${untitled(r.b)} on ${r.board.name}`}
                onClick={() => openCard(r)}
              >
                ↗
              </Button>
              <div className="vwho">
                {cell}
                <small>{r.board.name}</small>
              </div>
            </div>
          </th>
        );
      })}
    </tr>
  );
}
function Cell({ r, col, label, cols }: { r: Row; col: Column; label: string; cols: Column[] }) {
  const edit = useList((s) => (s.edit?.key === r.key && low(s.edit.col) === low(col) ? s.edit : null)),
    v = textOf(r.board, r.b, col);
  if (edit) return <Editor edit={edit} label={label} cols={cols} />;
  return (
    <Button
      className={v ? 'vname' : 'vname none'}
      aria-label={`${label}: ${v || 'empty'}. Edit`}
      onClick={() => startCell(r.key, col)}
    >
      {v || (col === 'title' ? 'Untitled' : '\u00a0')}
    </Button>
  );
}
function Editor({ edit, label, cols }: { edit: Editing; label: string; cols: Column[] }) {
  const el = useRef<HTMLInputElement>(null),
    text = useList((s) => s.text);
  useLayoutEffect(() => {
    const it = el.current!;
    it.focus({ preventScroll: true });
    it.setSelectionRange(it.value.length, it.value.length);
    it.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);
  // Leaving by a tap elsewhere ends the edit, but only after that tap has done its work.
  const left = () =>
    setTimeout(() => {
      const it = el.current;
      if (it && useList.getState().edit === edit && document.activeElement !== it && document.hasFocus()) endCell();
    }, 0);
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Tab')) return;
    e.preventDefault();
    if (e.key === 'Tab') stepCell(edit, cols, e.shiftKey ? -1 : 1, 0);
    else stepCell(edit, cols, 0, 1);
  };
  return (
    <input
      className="vedit"
      ref={el}
      value={text}
      aria-label={label}
      autoComplete="off"
      enterKeyHint="next"
      placeholder={edit.col === 'title' ? 'Name' : ''}
      onChange={(e) => typeText(e.target.value)}
      onBlur={left}
      onKeyDown={key}
    />
  );
}
