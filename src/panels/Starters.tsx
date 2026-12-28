// Project templates: saving a project as one, starting from one, and deleting them.
import { useMemo, useState } from 'react';
import { touched } from '../core/backup';
import { boardsIn, project } from '../core/projects';
import { removeStarter, saveStarter, starters, startFrom, type Starter } from '../core/starters';
import { boardsChanged, openPanel, plural, toast } from '../state/actions';
import { openAtlas, projectsChanged } from '../state/projects';
import { useUi } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { useBoards } from './Search';
import { Sheet } from './Sheet';

/** Read again when one changes. */
function useStarters() {
  const changed = useUi((s) => s.boards);
  return useMemo(() => starters(), [changed]); // eslint-disable-line react-hooks/exhaustive-deps -- reads storage
}
function begin(t: Starter) {
  const did = startFrom(t);
  projectsChanged(!!did);
  if (!did) return;
  openAtlas(did.id);
  openPanel({ name: 'project', id: did.id, focus: true });
}
/** Shown under New project once there are any. */
export function StartProject() {
  const all = useStarters();
  if (!all.length) return null;
  return (
    <div className="starters">
      <div role="group" aria-label="Project templates">
        <span>From a template</span>
        <Row>
          {all.map((t) => (
            <Button key={t.id} onClick={() => begin(t)}>
              {t.name}
            </Button>
          ))}
        </Row>
      </div>
    </div>
  );
}
/** The list in the Templates panel. */
export function StarterList() {
  const all = useStarters();
  if (!all.length) return null;
  const discard = (t: Starter) => {
    const back = removeStarter(t.id);
    boardsChanged();
    toast(`Deleted ${t.name}`, 'Undo', () => {
      back();
      boardsChanged();
    });
  };
  return (
    <>
      <h3>Your project templates</h3>
      <ul>
        {all.map((t) => (
          <ListRow
            key={t.id}
            title={t.name}
            sub={`${plural(t.content.length, 'board')}, saved ${new Date(t.updated).toLocaleDateString()}. Tap to start a project`}
            onPick={() => begin(t)}
          >
            <Button look="act" aria-label={`Delete template ${t.name}`} onClick={() => discard(t)}>
              Delete
            </Button>
          </ListRow>
        ))}
      </ul>
    </>
  );
}
const KEEP = [
  ['all', 'With its content'],
  ['bare', 'Only the structure'],
] as const;
export function SaveStarter({ id }: { id: string }) {
  const p = project(id),
    all = useBoards(),
    others = useStarters(),
    [name, setName] = useState(p?.name ?? ''),
    [how, setHow] = useState<'all' | 'bare'>('bare');
  if (!p) return null;
  const n = boardsIn(p, all).length;
  const save = () => {
    const ok = saveStarter(p, all, name.trim() || p.name, how === 'bare');
    if (!ok) return toast('There is not enough storage in this browser, so the template was not saved.');
    touched();
    boardsChanged();
    openPanel({ name: 'project', id });
    toast('Saved. Start from it in Boards, under New project');
  };
  return (
    <Sheet title="Project template">
      <p>Keeps {plural(n, 'board')} to start other projects from. The project itself stays as it is.</p>
      <Field label="Name of the template">
        <TextInput id="f-starter" value={name} placeholder={p.name} onText={setName} />
      </Field>
      <Segmented label="What to keep" options={KEEP} value={how} onPick={setHow} />
      <p>
        {how === 'all'
          ? 'Everything as it is now, notes and values included.'
          : 'Boards, blocks, kinds, field names, links and colours. Notes, field values and inboxes start empty.'}
      </p>
      {others.some((t) => t.name.toLowerCase() === (name.trim() || p.name).toLowerCase()) && (
        <p>There is already a project template with this name. This makes a second one.</p>
      )}
      <Row>
        <Button look="fill" disabled={!n} onClick={save}>
          Save as template
        </Button>
        <Button onClick={() => openPanel({ name: 'project', id })}>Back</Button>
      </Row>
    </Sheet>
  );
}
