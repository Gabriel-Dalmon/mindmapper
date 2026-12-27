import { useState } from 'react';
import { parse, STRUCTURES } from '../core/formats';
import { change, create, open, remove, S } from '../core/store';
import { STRUCTURE_HINTS } from '../core/structures';
import { STARTERS, TEMPLATES } from '../core/templates';
import type { Board } from '../core/types';
import { boardsChanged, closePanel, openAny, openPanel, plural, setStructure, toast } from '../state/actions';
import { useBoard } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { BackupReminder, BackupSection } from './Backup';
import { BoardPointers } from './Refs';
import { Results, useBoards } from './Search';
import { Sheet } from './Sheet';
import { OwnStarters } from './Templates';
import { ThemePicker } from './ThemePicker';

export function Boards({ rename, find }: { rename?: boolean; find?: boolean }) {
  const [query, setQuery] = useState('');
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
      {query.trim() ? <Results query={query} /> : <Overview rename={rename} />}
    </Sheet>
  );
}
function Overview({ rename }: { rename?: boolean }) {
  const board = useBoard(),
    [typed, setTyped] = useState({ text: '', saved: '' }); // spaces at the end, or nothing yet, are not saved
  return (
    <>
      <BackupReminder />
      <Field label="Name of this board">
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
      <BoardPointers />
      <h3>Start a new board</h3>
      <Row>
        <Button
          look="fill"
          onClick={() => {
            create({ name: 'New board' });
            openPanel({ name: 'boards', rename: true });
          }}
        >
          Blank
        </Button>
        <Button onClick={() => openPanel({ name: 'import' })}>Import…</Button>
      </Row>
      <Starters />
      <Row>
        <Button onClick={() => openPanel({ name: 'templates' })}>Save or edit templates…</Button>
      </Row>
      <h3>Your boards</h3>
      <BoardList />
      <ThemePicker />
      <BackupSection />
      <Row>
        <Button onClick={() => openPanel({ name: 'problem' })}>Report a problem</Button>
      </Row>
    </>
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
                create(parse(TEMPLATES[n]));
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
function BoardList() {
  const board = useBoard(),
    all = useBoards();
  const discard = (b: Board) => {
    const back = remove(b.id),
      current = b.id === S.board.id;
    if (current) openAny();
    boardsChanged();
    toast(`Deleted ${b.name}`, 'Undo', () => {
      back();
      if (current) open(b.id);
      boardsChanged();
    });
  };
  const about = (b: Board) =>
    [
      `${b.blocks.length} blocks`,
      `${b.links.length} links`,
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
          current={b.id === board.id}
          onPick={() => {
            closePanel();
            open(b.id);
          }}
        >
          <Button look="act" onClick={() => create({ ...b, name: b.name + ' copy' })}>
            Copy
          </Button>
          <Button look="act" onClick={() => discard(b)}>
            Delete
          </Button>
        </ListRow>
      ))}
    </ul>
  );
}
