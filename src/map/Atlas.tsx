// A project's own map: a card for each of its boards. Tapping one opens it; a long press, or the mouse, moves it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { atlas } from '../core/projects';
import { edges, layout } from '@mindmapper/layout';
import type { Content, Project } from '@mindmapper/format';
import { useBoards, useProjectOf } from '../state/stored';
import { openPanel } from '../state/messages';
import { closeAtlas, placeCards, showBoard, startBoard } from '../state/projects';
import { useUi } from '../state/ui';
import { Button } from '../ui/controls';
import { Guarded } from '../ui/Guarded';
import { Icon } from '../ui/Icon';
import { BlockList } from '../views/BlockList';
import { ProjectTimeline } from '../views/Timeline';
import { openList } from '../views/list';
import { $ } from '../dom';
import { atlasCamera, fitAtlas } from './atlasCamera';
import { BlockCard } from './BlockCard';
import { attach, type Lift } from '@mindmapper/surface';
import { LinkLabel, LinkLine } from './Links';
import { Tool, ToastBar } from './Tools';

function Cards({ p, content }: { p: Project; content: Content }) {
  const looks = useUi((s) => s.looks),
    [lift, setLift] = useState<Lift | null>(null),
    map = useMemo(() => layout(content), [content, looks]), // eslint-disable-line react-hooks/exhaustive-deps -- text sizes
    last = useRef({ p, content, map });
  useLayoutEffect(() => {
    last.current = { p, content, map };
  });
  useLayoutEffect(() => {
    if (!atlasCamera.restore()) fitAtlas(last.current.map);
    return attach($('astage'), atlasCamera, {
      but: '#toast',
      tap: showBoard,
      lift: setLift,
      drop: (l) => placeCards(last.current.p, last.current.content, 'Moved', l),
    });
  }, [p.id]);
  const at = lift && new Map(map);
  if (lift && at?.has(lift.id)) {
    const r = at.get(lift.id)!;
    at.set(lift.id, { ...r, x: r.x + lift.dx, y: r.y + lift.dy });
  }
  const shown = at ?? map,
    lines = edges(content, shown);
  return (
    <>
      <div id="astage">
        <div id="aworld" className="world">
          <svg className="lines" aria-hidden="true">
            {lines.map((e) => (
              <LinkLine key={e.link.id} id={e.link.id} tone="" d={e.d} tip={e.tip} />
            ))}
          </svg>
          {[...shown].map(
            ([id, r]) =>
              r.visible && (
                <BlockCard
                  key={id}
                  r={r}
                  selected={false}
                  near={false}
                  lift={null}
                  drop={lift?.id === id}
                  looks={looks}
                />
              ),
          )}
          {lines.map(
            (e) =>
              e.link.label && <LinkLabel key={e.link.id} id={e.link.id} tone="" x={e.x} y={e.y} text={e.link.label} />,
          )}
        </div>
        {!content.blocks.length && (
          <div className="none">
            <b>No boards yet</b>
            <span>Add a new one, or use Edit to pick existing ones.</span>
          </div>
        )}
        <ToastBar />
      </div>
      <nav aria-label="Project tools">
        <Tool icon="edit" text="Edit" onPick={() => openPanel({ name: 'project', id: p.id })} />
        <Tool icon="views" text="List" onPick={() => openList(p.id)} />
        <Tool
          icon="add"
          text="Add"
          main
          onPick={() => {
            startBoard({ name: 'New board' }, p.id);
            openPanel({ name: 'boards', rename: true });
          }}
        />
        <Tool icon="share" text="Export" onPick={() => openPanel({ name: 'exportProject', id: p.id })} />
        <Tool icon="fit" text="Fit" onPick={() => fitAtlas(map)} />
      </nav>
    </>
  );
}
function Open({ id }: { id: string }) {
  const list = useUi((s) => s.list),
    folder = useUi((s) => s.folder),
    all = useBoards(),
    p = useProjectOf(id);
  const content = useMemo(() => p && atlas(p, all), [p, all]);
  useEffect(() => {
    if (!p) closeAtlas(); // deleted in another tab
  }, [p]);
  if (!p || !content) return null;
  const waits =
    folder &&
    (folder.state !== 'same' || folder.copies.length > 0 || [...folder.files.values()].some((f) => f.state !== 'same'));
  if (list === 'dates') return <ProjectTimeline p={p} />;
  if (list) return <BlockList p={p} />;
  return (
    <>
      <header>
        <Button className="home" aria-label="Boards" onClick={() => openPanel({ name: 'boards' })}>
          <Icon name="menu" />
          <h1>{p.name}</h1>
        </Button>
        {folder && (
          <Button
            className={waits ? 'ic due' : 'ic'}
            aria-label={waits ? `Folder ${folder.name}, not up to date` : `Folder ${folder.name}`}
            onClick={() => openPanel({ name: 'folder', id: p.id })}
          >
            <Icon name="file" />
          </Button>
        )}
        <Button look="fill" onClick={closeAtlas}>
          Close
        </Button>
      </header>
      <Cards p={p} content={content} />
    </>
  );
}
export function Atlas() {
  const id = useUi((s) => s.atlas);
  return (
    <section id="atlas" aria-label="Project" hidden={!id}>
      {id && (
        <Guarded part="atlas" onClose={closeAtlas}>
          <Open id={id} />
        </Guarded>
      )}
    </section>
  );
}
