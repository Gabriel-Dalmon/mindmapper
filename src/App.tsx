import { useLayoutEffect, useRef } from 'react';
import { find, nameOf, rootOf } from './core/layout';
import { redo, S, undo } from './core/store';
import { BoardMap } from './map/BoardMap';
import { fit } from './map/camera';
import { PanelHost } from './panels/Panel';
import { addNext, editBlock, enter, openPanel, plural, select, startLink, startWalk } from './state/actions';
import { ui, useBoard, useUi } from './state/ui';
import { Button } from './ui/controls';
import { Guarded } from './ui/Guarded';
import { Icon, type IconName } from './ui/Icon';
import { openViews } from './views/state';
import { Views } from './views/Views';
import { Walk } from './walk/Walk';

function Header({ inert }: { inert: boolean }) {
  const { name } = useBoard(),
    due = useUi((s) => s.due);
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
/** The way back up from a subgraph. */
function Crumbs({ inert }: { inert: boolean }) {
  const board = useBoard(),
    root = useUi((s) => s.root),
    el = useRef<HTMLDivElement>(null),
    path: string[] = [];
  for (let r = root; r; r = rootOf(board, r)) path.unshift(r);
  useLayoutEffect(() => {
    el.current!.scrollLeft = 1e4;
  }, [root]);
  const goTo = (r: string | null) => {
    const from = path[r ? path.indexOf(r) + 1 : 0];
    enter(r);
    const { linking, panel } = ui.getState();
    if (!linking && from && panel?.name !== 'sort') select(from);
  };
  return (
    <div id="crumbs" role="navigation" aria-label="Subgraph path" hidden={!path.length} inert={inert} ref={el}>
      {[null, ...path].map((r) => (
        <Button key={r ?? ''} disabled={r === root} aria-current={r === root ? 'page' : false} onClick={() => goTo(r)}>
          {r ? nameOf(board, r) : board.name}
        </Button>
      ))}
    </div>
  );
}

interface ToolProps {
  icon: IconName;
  text: string;
  onPick: () => void;
  main?: boolean;
  count?: number;
}
const Tool = ({ icon, text, onPick, main, count }: ToolProps) => (
  <Button
    look={main ? 'fill' : 'plain'}
    aria-label={count ? `${text}, ${plural(count, 'idea')} waiting` : undefined}
    onClick={onPick}
  >
    <Icon name={icon} />
    {text}
    {!!count && (
      <span className="count" aria-hidden="true">
        {count}
      </span>
    )}
  </Button>
);
/** Five tools at most, so each is wide enough for a thumb. */
function Toolbar({ inert }: { inert: boolean }) {
  const board = useBoard(),
    id = useUi((s) => s.sel),
    linking = useUi((s) => s.linking);
  let tools: ToolProps[];
  if (linking) tools = [{ icon: 'close', text: 'Cancel link', onPick: () => ui.setState({ linking: null }) }];
  else if (id)
    tools = [
      { icon: 'edit', text: 'Edit', onPick: () => editBlock(id) },
      { icon: 'next', text: 'Next', onPick: () => addNext(id), main: true },
      { icon: 'link', text: 'Link', onPick: () => startLink(id) },
      find(board, id)?.graph
        ? { icon: 'into', text: 'Open', onPick: () => enter(id) }
        : { icon: 'add', text: 'Inside', onPick: () => openPanel({ name: 'add', parent: id }) },
      { icon: 'walk', text: 'Walk', onPick: () => startWalk(id) },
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
  const covered = useUi((s) => s.views || !!s.walk); // by a full-screen view: nothing behind it can be reached
  return (
    <Guarded part="app">
      <Header inert={covered} />
      <Crumbs inert={covered} />
      <BoardMap inert={covered} />
      <Toolbar inert={covered} />
      <PanelHost inert={covered} />
      <Walk />
      <Views />
    </Guarded>
  );
}
