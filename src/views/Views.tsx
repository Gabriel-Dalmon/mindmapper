import { useLayoutEffect, useRef } from 'react';
import { kidsOf } from '@mindmapper/format';
import { S } from '../core/store';
import { foldAll, tidy } from '../state/edits';
import { openPanel } from '../state/messages';
import { useBoard, useUi } from '../state/ui';
import { Button, Chips, Segmented, TextInput } from '../ui/controls';
import { Guarded } from '../ui/Guarded';
import { Dates, useDateField } from './Dates';
import { NewColumn } from './NewColumn';
import { Outline } from './Outline';
import {
  addBelow,
  addColumn,
  askColumn,
  closeViews,
  forBoard,
  hush,
  PAGE,
  show,
  undoHere,
  useView,
  type Tab,
} from './state';
import { Table } from './Table';
import { BoardTimeline } from './Timeline';

const TABS: [Tab, string][] = [
  ['outline', 'Outline'],
  ['table', 'Table'],
  ['dates', 'Dates'],
];
export function Views() {
  const open = useUi((s) => s.views);
  return (
    <section id="views" role="dialog" aria-modal="true" aria-label="Views" hidden={!open}>
      {open && (
        <Guarded part="views" onClose={closeViews}>
          <Content />
        </Guarded>
      )}
    </section>
  );
}
function Content() {
  const { tab, tops } = useView(),
    body = useRef<HTMLDivElement>(null);
  useBoard();
  useLayoutEffect(() => {
    body.current!.scrollTo(0, 0);
  }, [tops]);
  return (
    <>
      <div className="vtop">
        <div className="vtabs" role="tablist">
          {TABS.map(([k, name]) => (
            <Button
              key={k}
              id={'v-' + k}
              role="tab"
              aria-selected={k === (tab === 'timeline' ? 'dates' : tab)}
              onClick={() => show({ tab: k })}
            >
              {name}
            </Button>
          ))}
        </div>
        <Button disabled={!S.undo.length} onClick={() => undoHere()}>
          Undo
        </Button>
        <Button look="fill" onClick={() => closeViews()}>
          Map
        </Button>
      </div>
      <Tools />
      <div className={'vbody ' + tab} ref={body}>
        {tab === 'outline' ? (
          <Outline />
        ) : tab === 'table' ? (
          <Table />
        ) : tab === 'dates' ? (
          <Dates />
        ) : (
          <BoardTimeline />
        )}
        <input id="v-keep" tabIndex={-1} aria-hidden="true" />
      </div>
      <Foot />
      <Said />
    </>
  );
}
function Tools() {
  const tab = useView((s) => s.tab),
    adding = useView((s) => s.adding),
    query = useView((s) => s.query);
  return (
    <div className="vtools">
      <TextInput
        id="f-find"
        type="search"
        value={query}
        placeholder="Search names, kinds, notes, fields"
        aria-label="Search"
        onText={(query) => show({ query })}
      />
      {tab === 'outline' ? (
        <OutlineTools />
      ) : tab === 'dates' || tab === 'timeline' ? (
        <DateTools />
      ) : adding ? (
        <NewColumn onAdd={addColumn} />
      ) : (
        <Kinds />
      )}
    </div>
  );
}
const DRAWN = [
  ['dates', 'List'],
  ['timeline', 'Timeline'],
] as const;
function DateTools() {
  const { all, field } = useDateField(),
    tab = useView((s) => (s.tab === 'timeline' ? 'timeline' : 'dates'));
  if (!all.length && tab === 'dates') return null;
  return (
    <>
      <Segmented label="Show dates as" options={DRAWN} value={tab} onPick={(tab) => show({ tab })} />
      {tab === 'dates' && all.length > 1 && (
        <Chips label="Order by" items={all} value={field} onPick={(date) => show({ date })} />
      )}
    </>
  );
}
function OutlineTools() {
  const { blocks } = useBoard();
  const foldList = () => show({ folded: new Set(blocks.filter((b) => kidsOf(S.board, b.id).length).map((b) => b.id)) });
  const all: [string, () => void][] = [
    ['Fold all on map', () => foldAll(false)],
    ['Unfold all on map', () => foldAll(true)],
    ['Tidy board', tidy],
  ];
  return (
    <div className="row chips">
      <Button
        disabled={!blocks.length}
        onClick={() => {
          closeViews();
          openPanel({ name: 'present' });
        }}
      >
        Present…
      </Button>
      <Button onClick={foldList}>Fold list</Button>
      <Button onClick={() => show({ folded: new Set() })}>Unfold list</Button>
      {all.map(([text, run]) => (
        <Button key={text} onClick={() => forBoard(text, run)}>
          {text}
        </Button>
      ))}
    </div>
  );
}
function Kinds() {
  const { blocks } = useBoard(),
    kind = useView((s) => s.kind),
    kinds = [...new Set(blocks.map((b) => b.kind).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return (
    <div className="row chips" role="group" aria-label="Kind">
      <Button onClick={() => askColumn(true)}>+ Field</Button>
      {[null, ...kinds].map((k) => (
        <Button key={k ?? ''} aria-pressed={k === kind} onClick={() => show({ kind: k })}>
          {k ?? 'All kinds'}
        </Button>
      ))}
    </div>
  );
}
function Foot() {
  const { blocks } = useBoard(),
    { tab, order, page } = useView(),
    table = tab === 'table',
    pages = Math.ceil(order.length / PAGE);
  return (
    <div className="vfoot">
      {tab !== 'dates' && tab !== 'timeline' && (
        <Button look="fill" onClick={() => addBelow(null)}>
          {table ? 'Add row' : 'Add block'}
        </Button>
      )}
      {table && pages > 1 ? (
        <div className="vpage">
          <Button aria-label="Previous rows" disabled={!page} onClick={() => show({ page: page - 1 })}>
            ←
          </Button>
          <span>{`${page * PAGE + 1}–${Math.min(order.length, (page + 1) * PAGE)} of ${order.length}`}</span>
          <Button aria-label="Next rows" disabled={page + 1 >= pages} onClick={() => show({ page: page + 1 })}>
            →
          </Button>
        </div>
      ) : (
        <span className="vcount">{table ? order.length : blocks.length} blocks</span>
      )}
    </div>
  );
}
function Said() {
  const said = useView((s) => s.said);
  return (
    <div className="vsay" role="status" hidden={!said}>
      <span>{said}</span>
      <Button
        onClick={() => {
          hush();
          undoHere();
        }}
      >
        Undo
      </Button>
    </div>
  );
}
