import { BOARD, remove } from '../core/storage';
import { parse, STRUCTURES, type Board, type Project } from '@mindmapper/format';
import { boardsIn, projectOf, projects } from '../core/projects';
import { change, open, S } from '../core/store';
import { STRUCTURE_HINTS } from '../core/structures';
import { tintsOf } from '../core/tint';
import { STARTERS, TEMPLATES } from '../core/templates';
import { closePanel, openPanel, plural, toast } from '../state/messages';
import { openFile } from '../state/boardfile';
import { canKeepFiles, canKeepFolders } from '../state/filed';
import { openFolder } from '../state/folder';
import { openAny } from '../state/files';
import { setSnap } from '../state/look';
import { setStructure } from '../state/edits';
import { setTint } from '../state/moving';
import { newProject, openAtlas, showBoard, startBoard, useProject } from '../state/projects';
import { useBoard, useUi } from '../state/ui';
import { Button, Check, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { BackupReminder, BackupSection } from './Backup';
import { ProjectList } from './Projects';
import { BoardPointers } from './Refs';
import { Results } from './Search';
import { useBoards } from '../state/stored';
import { Sheet } from './Sheet';
import { OwnStarters } from './Templates';
import { StartProject } from './Starters';
import { ThemePicker } from './ThemePicker';
import { useState } from 'react';

export function Boards({ rename, find }: { rename?: boolean; find?: boolean }) {
  const [query, setQuery] = useState(''),
    [near, setNear] = useState(false),
    home = useProject(),
    only = near ? home?.boards.map((b) => b.id).join(' ') : undefined;
  return (
    <Sheet title="Boards">
      <TextInput
        id="f-search"
        type="search"
        value={query}
        placeholder="Search all boards"
        aria-label="Search all boards"
        enterKeyHint="search"
        autoFocus={find}
        onText={setQuery}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {query.trim() ? (
        <>
          {home && (
            <Segmented
              label="Where to search"
              options={
                [
                  ['all', 'Everywhere'],
                  ['near', home.name],
                ] as const
              }
              value={near ? 'near' : 'all'}
              onPick={(k) => setNear(k === 'near')}
            />
          )}
          <Results query={query} only={only} />
        </>
      ) : (
        <Overview rename={rename} home={home} />
      )}
    </Sheet>
  );
}
/** The name and shape of the open board. */
function ThisBoard({ rename }: { rename?: boolean }) {
  const board = useBoard(),
    filed = useUi((s) => s.filed),
    [typed, setTyped] = useState({ text: '', saved: '' }); // spaces at the end, or nothing yet, are not saved
  return (
    <>
      <Field label="Board name">
        <TextInput
          id="f-board"
          value={typed.saved === board.name ? typed.text : board.name}
          autoFocus={rename}
          onFocus={(e) => rename && e.target.select()}
          onText={(text) => {
            const saved = text.trim() || 'Untitled board';
            setTyped({ text, saved });
            change((b) => {
              b.name = saved;
            }, 'name');
          }}
        />
      </Field>
      <StructurePicker />
      <TintPicker />
      <Row>
        <Button onClick={() => openPanel({ name: 'theme', id: null })}>Board theme…</Button>
        {canKeepFiles && (
          <Button onClick={() => openPanel({ name: 'file' })}>
            {filed ? `File: ${filed.name}` : 'Keep in a file…'}
          </Button>
        )}
      </Row>
      <BoardPointers />
    </>
  );
}
function Overview({ rename, home }: { rename?: boolean; home: Project | null }) {
  const atlas = useUi((s) => s.atlas),
    all = useBoards(),
    some = projects().length > 0,
    mine = home ? boardsIn(home, all) : [],
    loose = some ? all.filter((b) => !projectOf(b.id)) : all;
  return (
    <>
      <BackupReminder />
      {!atlas && <ThisBoard rename={rename} />}
      <h3>{home ? `New board in ${home.name}` : 'New board'}</h3>
      <Row>
        <Button
          look="fill"
          onClick={() => {
            startBoard({ name: 'New board' });
            openPanel({ name: 'boards', rename: true });
          }}
        >
          Blank
        </Button>
        <Button onClick={() => openPanel({ name: 'import' })}>Import…</Button>
        {canKeepFiles && <Button onClick={openFile}>Open a file…</Button>}
      </Row>
      <Starters />
      <Row>
        <Button onClick={() => openPanel({ name: 'templates' })}>Edit templates…</Button>
      </Row>
      {home && (
        <>
          <div className="grp">
            <h3>{home.name}</h3>
            {!atlas && <Button onClick={() => openAtlas(home.id)}>Open project</Button>}
            <Button onClick={() => openPanel({ name: 'project', id: home.id })}>Edit</Button>
          </div>
          <BoardList all={mine} />
        </>
      )}
      {loose.length > 0 && (
        <>
          <h3>{some ? 'Other boards' : 'Your boards'}</h3>
          <BoardList all={loose} />
        </>
      )}
      {(home ? projects().length > 1 : some) && (
        <>
          <h3>{home ? 'Other projects' : 'Projects'}</h3>
          <ProjectList but={home?.id} />
        </>
      )}
      <Row>
        <Button onClick={newProject}>New project…</Button>
        {canKeepFolders && <Button onClick={openFolder}>Open a folder…</Button>}
      </Row>
      <StartProject />
      <ThemePicker />
      <Snapping />
      <BackupSection />
      <Row>
        <Button onClick={() => openPanel({ name: 'problem' })}>Report a problem</Button>
      </Row>
    </>
  );
}
function Snapping() {
  const on = useUi((s) => s.snap);
  return (
    <Check id="f-snap" checked={on} onPick={setSnap}>
      Snap to other blocks
      <small>A block you move lines up with those around it.</small>
    </Check>
  );
}
/** Colours on the map only: the blocks keep their own. */
function TintPicker() {
  const board = useBoard(),
    tint = useUi((s) => s.tint);
  if (!board.blocks.length) return null;
  return (
    <Field label="Colour blocks by">
      <select id="f-tint" value={tint ?? ''} onChange={(e) => setTint(e.target.value || null)}>
        <option value="">Own colour</option>
        {tintsOf(board).map(([col, name]) => (
          <option key={col} value={col}>
            {name}
          </option>
        ))}
      </select>
    </Field>
  );
}
function StructurePicker() {
  const { structure } = useBoard();
  return (
    <div className="structure">
      <div className="cap" id="structure-cap">
        Structure
      </div>
      <Segmented
        labelledBy="structure-cap"
        options={STRUCTURES.map((k) => [k, STRUCTURE_HINTS[k].label] as const)}
        value={structure}
        onPick={setStructure}
      />
      <p>{STRUCTURE_HINTS[structure].about}</p>
    </div>
  );
}
const Starters = () => (
  <div className="starters">
    <OwnStarters />
    {STARTERS.map(([purpose, names]) => (
      <div key={purpose} role="group" aria-label={purpose}>
        <span>{purpose}</span>
        <Row>
          {names.map((n) => (
            <Button
              key={n}
              onClick={() => {
                closePanel();
                startBoard(parse(TEMPLATES[n]));
              }}
            >
              {n}
            </Button>
          ))}
        </Row>
      </div>
    ))}
  </div>
);
function BoardList({ all }: { all: Board[] }) {
  const board = useBoard(),
    atlas = useUi((s) => s.atlas);
  const discard = (b: Board) => {
    const back = remove(BOARD + b.id),
      current = b.id === S.board.id;
    if (current) openAny();
    toast(`Deleted ${b.name}`, 'Undo', () => {
      back();
      if (current) open(b.id);
    });
  };
  const about = (b: Board) =>
    [
      plural(b.blocks.length, 'block'),
      plural(b.links.length, 'link'),
      b.inbox.length && plural(b.inbox.length, 'idea'),
      new Date(b.updated).toLocaleDateString(),
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <ul>
      {all.map((b) => (
        <ListRow
          key={b.id}
          title={b.name}
          sub={about(b)}
          current={!atlas && b.id === board.id}
          onPick={() => showBoard(b.id)}
        >
          <Button look="act" onClick={() => startBoard({ ...b, name: b.name + ' copy' }, projectOf(b.id)?.id ?? null)}>
            Duplicate
          </Button>
          <Button look="act" onClick={() => discard(b)}>
            Delete
          </Button>
        </ListRow>
      ))}
    </ul>
  );
}
