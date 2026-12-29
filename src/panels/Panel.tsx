import { useLayoutEffect, type ReactNode } from 'react';
import { $ } from '../dom';
import { closePanel } from '../state/messages';
import { useUi, type Panel } from '../state/ui';
import { Guarded } from '../ui/Guarded';
import { AddRow } from './AddRow';
import { AddBlocks } from './AddBlocks';
import { CopyBackup, PickBoards, Restore } from './Backup';
import { BoardFile } from './BoardFile';
import { CopyPanel, FolderPanel } from './Folder';
import { Boards } from './Boards';
import { Find } from './Find';
import { Compare } from './Compare';
import { EditBlock } from './EditBlock';
import { EditLink } from './EditLink';
import { Export } from './Export';
import { Capture, SendIdea, SortIdeas } from './Ideas';
import { Import, Review } from './Import';
import { InsertBoard } from './InsertBoard';
import { ExportBlocks } from './ExportBlocks';
import { MoveOut } from './MoveOut';
import { NextBlocks } from './NextBlocks';
import { Paste } from './Paste';
import { PathTo } from './PathTo';
import { SaveStarter } from './Starters';
import { Suggested } from './Suggested';
import { Present } from './Present';
import { Several } from './Several';
import { Rename } from './Rename';
import { Problem } from './Problem';
import { ExportProject, ImportProject, ProjectPanel } from './Projects';
import { PointTo } from './Refs';
import { Templates } from './Templates';
import { ThemePanel, UseTheme } from './Theme';

function content(p: Panel): ReactNode {
  switch (p.name) {
    case 'block':
      return <EditBlock id={p.id} focus={p.focus} refs={p.refs} />;
    case 'link':
      return <EditLink id={p.id} focus={p.focus} />;
    case 'add':
      return <AddBlocks parent={p.parent} />;
    case 'next':
      return <NextBlocks start={p.start} />;
    case 'point':
      return <PointTo id={p.id} />;
    case 'path':
      return <PathTo id={p.id} to={p.to} arrows={p.arrows} />;
    case 'suggested':
      return <Suggested id={p.id} />;
    case 'compare':
      return <Compare id={p.id} also={p.also} adding={p.adding} />;
    case 'paste':
      return <Paste parent={p.parent} />;
    case 'starter':
      return <SaveStarter id={p.id} />;
    case 'present':
      return <Present />;
    case 'moveOut':
      return <MoveOut ids={p.ids} />;
    case 'insert':
      return <InsertBoard into={p.into} />;
    case 'capture':
      return <Capture />;
    case 'sort':
      return <SortIdeas at={p.at} said={p.said} />;
    case 'send':
      return <SendIdea at={p.at} />;
    case 'boards':
      return <Boards rename={p.rename} find={p.find} />;
    case 'templates':
      return <Templates id={p.id} />;
    case 'export':
      return <Export />;
    case 'import':
      return <Import />;
    case 'review':
      return <Review inc={p.inc} from={p.from} />;
    case 'file':
      return <BoardFile />;
    case 'copy':
      return <CopyPanel id={p.id} file={p.file} board={p.board} clashes={p.clashes} />;
    case 'folder':
      return <FolderPanel id={p.id} />;
    case 'project':
      return <ProjectPanel id={p.id} focus={p.focus} />;
    case 'exportProject':
      return <ExportProject id={p.id} />;
    case 'addRow':
      return <AddRow id={p.id} />;
    case 'exportBlocks':
      return <ExportBlocks id={p.id} />;
    case 'importProject':
      return <ImportProject got={p.got} />;
    case 'copyBackup':
      return <CopyBackup made={p.made} />;
    case 'restore':
      return <Restore text={p.text} />;
    case 'found':
      return <PickBoards found={p.found} />;
    case 'theme':
      return <ThemePanel id={p.id} />;
    case 'useTheme':
      return <UseTheme id={p.id} got={p.got} />;
    case 'several':
      return <Several />;
    case 'find':
      return <Find replace={p.replace} />;
    case 'rename':
      return <Rename {...p} />;
    case 'problem':
      return <Problem />;
  }
}
/** Panels with the same key keep their scroll position and what was typed; another key starts afresh. */
const keyOf = (p: Panel | null) =>
  p && [p.name, 'id' in p && p.id, 'start' in p && p.start, 'to' in p && p.to].filter(Boolean).join(' ');

let tall = [0, 0];
/** On phones the panel hangs from the top: the keyboard rises over the map, never over the fields. */
function dock() {
  if (tall[0] !== innerWidth) tall = [innerWidth, 0];
  tall[1] = Math.max(tall[1], innerHeight); // the height without a keyboard
  const top = $('stage').offsetTop,
    wide = innerWidth >= 800,
    { style } = $('sheet');
  style.top = wide ? '' : top + 'px';
  style.maxHeight = wide ? '' : Math.round((tall[1] - top - 65) * 0.64) + 'px';
}
export function PanelHost({ inert }: { inert: boolean }) {
  const panel = useUi((s) => s.panel);
  useUi((s) => s.root); // the subgraph path moves the map, and the panel with it
  useLayoutEffect(dock);
  useLayoutEffect(() => {
    addEventListener('resize', dock);
    return () => removeEventListener('resize', dock);
  }, []);
  return (
    <section id="sheet" aria-label="Panel" key={keyOf(panel)} hidden={!panel} inert={inert}>
      {panel && (
        <Guarded part={panel.name} onClose={closePanel}>
          {content(panel)}
        </Guarded>
      )}
    </section>
  );
}
