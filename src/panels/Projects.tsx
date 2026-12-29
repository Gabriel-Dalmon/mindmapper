// Projects: naming one, choosing its boards, and taking it out of the app as a whole.
import { useRef, useState } from 'react';
import { moveBoard, boardsIn, createProject, projectOf, projects, withPatterns } from '../core/projects';
import { projectJSON, projectMarkdown, type ProjectText, isEmpty, themeOf, type Board } from '@mindmapper/format';
import { compare } from '@mindmapper/layout';
import { S } from '../core/store';
import { closePanel, openPanel, plural, toast } from '../state/messages';
import { canKeepFolders } from '../state/filed';
import { copyText, download } from '../state/files';
import {
  deleteProject,
  duplicateProject,
  openAtlas,
  tidyAtlas,
  saveProject,
  showBoard,
  startBoard,
  useProject,
} from '../state/projects';
import { useUi } from '../state/ui';
import { Button, Check, Code, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { openList } from '../views/list';
import { saveProjectFile } from './Backup';
import { useBoards, useProjectOf } from '../state/stored';
import { Sheet } from './Sheet';

/** The other projects, each a way to its map. */
export function ProjectList({ but }: { but?: string }) {
  const all = useBoards();
  return (
    <ul>
      {projects()
        .filter((p) => p.id !== but)
        .map((p) => (
          <ListRow
            key={p.id}
            title={p.name}
            sub={plural(boardsIn(p, all).length, 'board')}
            onPick={() => openAtlas(p.id)}
          />
        ))}
    </ul>
  );
}

export function ProjectPanel({ id, focus }: { id: string; focus?: boolean }) {
  const p = useProjectOf(id),
    all = useBoards(),
    atlas = useUi((s) => s.atlas),
    folder = useUi((s) => s.folder),
    [typed, setTyped] = useState({ text: '', saved: '' });
  if (!p) return null;
  const where = (b: Board) => {
    const q = projectOf(b.id);
    return q && q.id !== id ? `Now in ${q.name}` : plural(b.blocks.length, 'block');
  };
  return (
    <Sheet title="Project">
      <Field label="Project name">
        <TextInput
          id="f-project"
          value={typed.saved === p.name ? typed.text : p.name}
          autoFocus={focus}
          onFocus={(e) => focus && e.target.select()}
          onText={(text) => {
            const name = text.trim() || 'Untitled project';
            setTyped({ text, saved: name });
            saveProject({ ...p, name });
          }}
        />
      </Field>
      <Row>
        {atlas !== id && (
          <Button look="fill" onClick={() => openAtlas(id)}>
            Open project
          </Button>
        )}
        {atlas !== id && <Button onClick={() => openList(id)}>List</Button>}
        <Button onClick={() => openList(id, 'dates')}>Timeline</Button>
        {atlas === id && (
          <Button
            onClick={() => {
              closePanel();
              tidyAtlas(p);
            }}
          >
            Tidy map
          </Button>
        )}
        <Button onClick={() => openPanel({ name: 'theme', id })}>Theme…</Button>
        <Button onClick={() => openPanel({ name: 'suggested', id })}>Suggested shortcuts…</Button>
        <Button onClick={() => openPanel({ name: 'exportProject', id })}>Export…</Button>
        {canKeepFolders && (
          <Button onClick={() => openPanel({ name: 'folder', id })}>
            {folder?.project === id ? `Folder: ${folder.name}` : 'Keep in a folder…'}
          </Button>
        )}
        <Button onClick={() => saveProjectFile(p)}>Save file</Button>
        <Button onClick={() => duplicateProject(p)}>Duplicate</Button>
        <Button onClick={() => openPanel({ name: 'starter', id })}>Save as template…</Button>
      </Row>
      <p>Save file keeps the whole project. Open it elsewhere with Restore.</p>
      <h3>Boards</h3>
      <ul>
        {[...all]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((b) => (
            <li key={b.id}>
              <Check
                id={'f-in-' + b.id}
                checked={p.boards.some((m) => m.id === b.id)}
                onPick={(on) => moveBoard(b.id, on ? id : null)}
              >
                {b.name}
                <small>{where(b)}</small>
              </Check>
            </li>
          ))}
      </ul>
      <Row>
        <Button look="bad" onClick={() => deleteProject(p)}>
          Delete project
        </Button>
      </Row>
      <p>Its boards are kept.</p>
    </Sheet>
  );
}

const FORMATS = [
  ['ai', 'For AI'],
  ['json', 'JSON'],
] as const;
export function ExportProject({ id }: { id: string }) {
  const p = useProjectOf(id),
    all = useBoards(),
    [format, setFormat] = useState<(typeof FORMATS)[number][0]>('ai'),
    [layout, setLayout] = useState(false),
    [hidden, setHidden] = useState(true),
    [theme, setTheme] = useState(false),
    box = useRef<HTMLTextAreaElement>(null);
  if (!p) return null;
  const boards = boardsIn(p, all).map(withPatterns),
    text = (format === 'ai' ? projectMarkdown : projectJSON)(p, boards, { layout, hidden, theme });
  return (
    <Sheet title={`Export ${p.name}`}>
      <Segmented label="Format" options={FORMATS} value={format} onPick={setFormat} />
      <p>{plural(boards.length, 'board')} in one text. You can edit it and import it back.</p>
      <Check id="f-layout" checked={layout} onPick={setLayout}>
        Include layout
      </Check>
      {boards.some((b) => !isEmpty(themeOf(b))) && (
        <Check id="f-with-theme" checked={theme} onPick={setTheme}>
          Include theme
        </Check>
      )}
      {boards.some((b) => b.blocks.some((k) => k.detail)) && (
        <Check id="f-hidden" checked={hidden} onPick={setHidden}>
          Include hidden notes
        </Check>
      )}
      <Code id="f-out" ref={box} value={text} aria-label="Exported text" />
      <Row>
        <Button look="fill" onClick={() => copyText(text, box.current)}>
          Copy
        </Button>
        <Button onClick={() => download(format === 'ai' ? 'md' : 'json', text, p.name)}>
          Save .{format === 'ai' ? 'md' : 'json'}
        </Button>
        <Button onClick={() => openPanel({ name: 'import' })}>Import…</Button>
      </Row>
    </Sheet>
  );
}

/** A project someone pasted: each board is reviewed against the one here, or opened as a new one. */
export function ImportProject({ got }: { got: ProjectText }) {
  const all = useBoards(),
    here = useProject(),
    known = got.boards.filter((g) => all.some((b) => b.id === g.id)),
    // new boards join the project of those that are here already
    home = known.length ? projectOf(known[0].id!) : here;
  const openAll = () => {
    const id = createProject(got.name);
    if (!id) return toast('This browser is out of storage, so nothing was opened.');
    for (const g of got.boards) startBoard(g.inc, id, g.id ?? undefined);
    openAtlas(id);
  };
  const pick = (g: ProjectText['boards'][number], mine?: Board) => {
    if (mine) {
      showBoard(mine.id);
      return openPanel({ name: 'review', inc: g.inc, from: got });
    }
    const id = startBoard(g.inc, home?.id ?? null, g.id ?? undefined);
    openPanel({ name: 'importProject', got: { ...got, boards: got.boards.map((x) => (x === g ? { ...g, id } : x)) } });
  };
  const about = (g: ProjectText['boards'][number], mine?: Board) => {
    if (!mine) return `New, ${plural(g.inc.blocks.length, 'block')}${home ? `. Opens in ${home.name}` : ''}`;
    const n = compare(withPatterns(mine), g.inc).items.length;
    return n ? `${plural(n, 'difference')} to review` : 'Same as here';
  };
  return (
    <Sheet title={got.name}>
      <p>This text holds {plural(got.boards.length, 'board')}.</p>
      {!known.length && (
        <Row>
          <Button look="fill" onClick={openAll}>
            Open all as a new project
          </Button>
        </Row>
      )}
      <ul>
        {got.boards.map((g, i) => {
          const mine = all.find((b) => b.id === g.id);
          return (
            <ListRow
              key={i}
              title={g.inc.name}
              sub={about(g, mine)}
              current={mine?.id === S.board.id}
              onPick={() => pick(g, mine)}
            />
          );
        })}
      </ul>
      <Row>
        <Button onClick={() => openPanel({ name: 'import' })}>Back</Button>
      </Row>
    </Sheet>
  );
}
