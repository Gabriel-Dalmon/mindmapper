import { useLayoutEffect, useRef } from 'react';
import { find, nameOf, rootOf } from '@mindmapper/format';
import { redo, S, undo } from './core/store';
import { Atlas } from './map/Atlas';
import { BoardMap } from './map/BoardMap';
import { fit } from './map/camera';
import { Tool, type ToolProps } from './map/Tools';
import { PanelHost } from './panels/Panel';
import { addNext, editBlock, endTask, enter, select, startLink } from './state/moving';
import { duplicate } from './state/edits';
import { openPanel } from './state/messages';
import { startWalk } from './state/walking';
import { openAtlas, useProject } from './state/projects';
import { deletePicked, duplicatePicked, stopPicking } from './state/several';
import { cancelShape, closeShape, finishShape, isSoft, removeDot, toggleSoft, undoDot } from './state/shape';
import { doing, ui, useBoard, useDoing, useUi } from './state/ui';
import { Button } from './ui/controls';
import { Guarded } from './ui/Guarded';
import { Icon } from './ui/Icon';
import { openViews } from './views/state';
import { Views } from './views/Views';
import { Show } from './walk/Show';
import { Walk } from './walk/Walk';

function Header({ inert }: { inert: boolean }) {
  const { name } = useBoard(),
    due = useUi((s) => s.due),
    filed = useUi((s) => s.filed),
    waits = !!filed && filed.state !== 'same';
  return (
    <header inert={inert}>
      <Button
        id="boards"
        className={due ? 'due' : ''}
        aria-label={due ? 'Boards, backup suggested' : 'Boards'}
        onClick={() => openPanel({ name: 'boards' })}
      >
        <Icon name="menu" />
        <h1 id="name">{name}</h1>
      </Button>
      {filed && (
        <Button
          id="file"
          className={waits ? 'ic due' : 'ic'}
          aria-label={waits ? `${filed.name}, not up to date` : filed.name}
          onClick={() => openPanel({ name: 'file' })}
        >
          <Icon name="file" />
        </Button>
      )}
      <Button id="undo" className="ic" aria-label="Undo" disabled={!S.undo.length} onClick={undo}>
        <Icon name="undo" />
      </Button>
      <Button id="redo" className="ic" aria-label="Redo" disabled={!S.redo.length} onClick={redo}>
        <Icon name="redo" />
      </Button>
      <Button id="export" look="fill" onClick={() => openPanel({ name: 'export' })}>
        Export
      </Button>
    </header>
  );
}
/** The way back up: from a subgraph to its board, and from a board to its project. */
function Crumbs({ inert }: { inert: boolean }) {
  const board = useBoard(),
    root = useUi((s) => s.root),
    atlas = useUi((s) => s.atlas),
    home = useProject(),
    el = useRef<HTMLDivElement>(null),
    path: string[] = [];
  for (let r = root; r; r = rootOf(board, r)) path.unshift(r);
  useLayoutEffect(() => {
    el.current!.scrollLeft = 1e4;
  }, [root]);
  const goTo = (r: string | null) => {
    const from = path[r ? path.indexOf(r) + 1 : 0];
    enter(r);
    const { panel } = ui.getState();
    if (!doing('link') && from && panel?.name !== 'sort') select(from);
  };
  return (
    <div
      id="crumbs"
      role="navigation"
      aria-label="Path"
      hidden={!!atlas || !(home || path.length)}
      inert={inert}
      ref={el}
    >
      {home && <Button onClick={() => openAtlas(home.id)}>{home.name}</Button>}
      {[null, ...path].map((r) => (
        <Button key={r ?? ''} disabled={r === root} aria-current={r === root ? 'page' : false} onClick={() => goTo(r)}>
          {r ? nameOf(board, r) : board.name}
        </Button>
      ))}
    </div>
  );
}

/** Five tools at most, so each is wide enough for a thumb. */
function Toolbar({ inert }: { inert: boolean }) {
  const board = useBoard(),
    id = useUi((s) => s.sel),
    task = useUi((s) => s.task);
  let tools: ToolProps[];
  if (task?.name === 'shape') {
    const soft = isSoft(task);
    tools = [
      { icon: 'close', text: 'Cancel', onPick: cancelShape },
      { icon: 'undo', text: 'Undo', onPick: undoDot, off: !task.past.length },
      ...(!task.placing
        ? ([
            {
              icon: soft ? 'corner' : 'curve',
              text: soft ? 'Sharp' : 'Smooth',
              onPick: toggleSoft,
              off: !!task.link && task.dots.length < 3,
            },
            { icon: 'minus', text: 'Remove', onPick: removeDot, off: task.at === null },
            { icon: 'done', text: 'Done', onPick: finishShape, main: true },
          ] satisfies ToolProps[])
        : ([
            { icon: 'done', text: 'Close shape', onPick: closeShape, main: true, off: task.dots.length < 3 },
          ] satisfies ToolProps[])),
    ];
  } else if (task?.name === 'arrow') tools = [{ icon: 'close', text: 'Cancel arrow', onPick: endTask }];
  else if (task?.name === 'link') tools = [{ icon: 'close', text: 'Cancel link', onPick: endTask }];
  else if (task?.name === 'pick') {
    const off = !task.ids.size;
    tools = [
      { icon: 'done', text: 'Done', onPick: stopPicking },
      { icon: 'edit', text: 'Edit', onPick: () => openPanel({ name: 'several' }), off },
      { icon: 'copy', text: 'Duplicate', onPick: duplicatePicked, off },
      { icon: 'share', text: 'Export', onPick: () => openPanel({ name: 'export' }), off },
      { icon: 'bin', text: 'Delete', onPick: deletePicked, off },
    ];
  } else if (id)
    tools = [
      { icon: 'edit', text: 'Edit', onPick: () => editBlock(id) },
      { icon: 'next', text: 'Next', onPick: () => addNext(id), main: true },
      { icon: 'link', text: 'Link', onPick: () => startLink([id]) },
      find(board, id)?.graph
        ? { icon: 'into', text: 'Open', onPick: () => enter(id) }
        : { icon: 'add', text: 'Inside', onPick: () => openPanel({ name: 'add', parent: id }) },
      { icon: 'copy', text: 'Duplicate', onPick: () => duplicate(id) },
    ];
  else
    tools = [
      { icon: 'views', text: 'Views', onPick: () => openViews() },
      { icon: 'idea', text: 'Capture', onPick: () => openPanel({ name: 'capture' }), count: board.inbox.length },
      { icon: 'add', text: 'Add', onPick: () => openPanel({ name: 'add', parent: null }), main: true },
      { icon: 'walk', text: 'Walk', onPick: () => startWalk() },
      { icon: 'fit', text: 'Fit', onPick: fit },
    ];
  return (
    <nav id="bar" aria-label="Tools" inert={inert}>
      {tools.map((t) => (
        <Tool key={t.text} {...t} />
      ))}
    </nav>
  );
}
export function App() {
  const full = useUi((s) => s.views || !!s.walk || !!s.show), // a full-screen view: nothing behind it can be reached
    covered = useUi((s) => !!s.atlas) || full, // panels open over a project's map
    drawing = !!useDoing('shape');
  return (
    <Guarded part="app">
      <Header inert={covered || drawing} />
      <Crumbs inert={covered || drawing} />
      <BoardMap inert={covered} />
      <Toolbar inert={covered} />
      <Atlas />
      <PanelHost inert={full} />
      <Walk />
      <Views />
      <Show />
    </Guarded>
  );
}
