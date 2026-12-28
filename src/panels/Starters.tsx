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
        <span>Yours</span>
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
            sub={`${plural(t.content.length, 'board')}, saved ${new Date(t.updated).toLocaleDateString()}`}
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
  ['all', 'Everything'],
  ['bare', 'Structure only'],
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
    if (!ok) return toast('This browser is out of storage, so the template was not saved.');
    touched();
    boardsChanged();
    openPanel({ name: 'project', id });
    toast('Saved. Find it in Boards, under New project');
  };
  return (
    <Sheet title="Project template">
      <p>Start other projects from a copy of {n === 1 ? 'this board' : `these ${n} boards`}.</p>
      <Field label="Template name">
        <TextInput id="f-starter" value={name} placeholder={p.name} onText={setName} />
      </Field>
      <Segmented label="What to keep" options={KEEP} value={how} onPick={setHow} />
      <p>{how === 'all' ? 'Notes and field values are included.' : 'Notes, field values and ideas start empty.'}</p>
      {others.some((t) => t.name.toLowerCase() === (name.trim() || p.name).toLowerCase()) && (
        <p>A template with this name exists. This adds a second one.</p>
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
