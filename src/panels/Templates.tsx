// Templates people made: saving the open board as one, and looking after them.
import { useMemo, useState } from 'react';
import { touched } from '../core/backup';
import { bare, removeTemplate, saveTemplate, templates } from '../core/own';
import { withPatterns } from '../core/projects';
import { S } from '../core/store';
import type { Board, Content } from '../core/types';
import { boardsChanged, closePanel, openPanel, plural, toast } from '../state/actions';
import { startBoard } from '../state/projects';
import { useBoard, useUi } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { StarterList } from './Starters';
import { Sheet } from './Sheet';

/** Read again when one changes. */
function useTemplates() {
  const changed = useUi((s) => s.boards);
  return useMemo(() => templates(), [changed]); // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
}
function keep(from: Content, id?: string) {
  const ok = saveTemplate(from, id);
  if (ok) {
    touched();
    boardsChanged();
  } else toast('There is not enough storage in this browser, so the template was not saved.');
  return ok;
}

/** Their own starters, shown with the built-in ones once there are any. */
export function OwnStarters() {
  const all = useTemplates();
  if (!all.length) return null;
  return (
    <div role="group" aria-label="Yours">
      <span>Yours</span>
      <Row>
        {all.map((t) => (
          <Button
            key={t.id}
            onClick={() => {
              closePanel();
              startBoard(t);
            }}
          >
            {t.name}
          </Button>
        ))}
      </Row>
    </div>
  );
}

const KEEP = [
  ['all', 'With its content'],
  ['bare', 'Only the structure'],
] as const;
type Keep = (typeof KEEP)[number][0];
const taken = (how: Keep, name: string): Content => {
  const board = withPatterns(S.board);
  return { ...(how === 'bare' ? bare(board) : board), name };
};
const KeepPicker = ({ value, onPick }: { value: Keep; onPick: (k: Keep) => void }) => (
  <>
    <Segmented label="What to keep" options={KEEP} value={value} onPick={onPick} />
    <p>
      {value === 'all'
        ? 'Everything as it is now, notes and values included.'
        : 'Blocks, kinds, field names, links, colours and layout. Notes, field values, pointers to other boards and the inbox start empty.'}
    </p>
  </>
);

export function Templates({ id }: { id?: string }) {
  const all = useTemplates(),
    one = all.find((t) => t.id === id);
  if (one) return <OneTemplate key={one.id} t={one} />;
  return (
    <Sheet title="Templates">
      <SaveThis all={all} />
      {all.length > 0 && <h3>Your templates</h3>}
      <ul>
        {all.map((t) => (
          <ListRow key={t.id} title={t.name} sub={about(t)} onPick={() => openPanel({ name: 'templates', id: t.id })} />
        ))}
      </ul>
      <StarterList />
    </Sheet>
  );
}
const about = (t: Board) => `${plural(t.blocks.length, 'block')}, saved ${new Date(t.updated).toLocaleDateString()}`;

function SaveThis({ all }: { all: Board[] }) {
  const board = useBoard(),
    [name, setName] = useState(board.name),
    [how, setHow] = useState<Keep>('all'),
    text = name.trim() || board.name;
  return (
    <>
      <p>Save the open board to start others from it. The board itself stays as it is.</p>
      <Field label="Name of the template">
        <TextInput id="f-template" value={name} placeholder={board.name} onText={setName} />
      </Field>
      <div className="cap">What to keep</div>
      <KeepPicker value={how} onPick={setHow} />
      {all.some((t) => t.name.toLowerCase() === text.toLowerCase()) && (
        <p>There is already a template with this name. To replace it, pick it below.</p>
      )}
      <Row>
        <Button
          look="fill"
          onClick={() => {
            if (!keep(taken(how, text))) return;
            openPanel({ name: 'boards' });
            toast(`Saved. Start from it under “Yours”`);
          }}
        >
          Save as template
        </Button>
      </Row>
    </>
  );
}
function OneTemplate({ t }: { t: Board }) {
  const board = useBoard(),
    [name, setName] = useState(t.name),
    [how, setHow] = useState<Keep>('all');
  const leave = (said: string, back: () => unknown) => {
    boardsChanged();
    openPanel({ name: 'boards' });
    toast(said, 'Undo', () => {
      back();
      boardsChanged();
    });
  };
  return (
    <Sheet title="Template">
      <Field label="Name of the template">
        <TextInput
          id="f-template"
          value={name}
          onText={(text) => {
            setName(text);
            if (text.trim()) keep({ ...t, name: text.trim() }, t.id);
          }}
        />
      </Field>
      <p>{about(t)}.</p>
      <h3>Replace with the open board</h3>
      <KeepPicker value={how} onPick={setHow} />
      <Row>
        <Button
          onClick={() => {
            if (keep(taken(how, t.name), t.id)) leave(`${t.name} replaced`, () => keep(t, t.id));
          }}
        >
          Replace with “{board.name}”
        </Button>
        <Button look="bad" onClick={() => leave(`Deleted ${t.name}`, removeTemplate(t.id))}>
          Delete template
        </Button>
      </Row>
    </Sheet>
  );
}
