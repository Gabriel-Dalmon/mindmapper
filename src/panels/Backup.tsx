import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  counted,
  damagedNote,
  done,
  fileName,
  type Group,
  isTime,
  makeBackup,
  many,
  readBackup,
  restoreBoards,
  status,
  when,
  write,
  type Found,
  type Item,
  type Made,
  WEEK,
} from '../core/backup';
import * as store from '../core/store';
import type { Project } from '../core/types';
import { boardsChanged, copyText, download, openAny, openPanel, toast } from '../state/actions';
import { useBoard, useUi } from '../state/ui';
import { Button, Code, Field, Row, TextArea } from '../ui/controls';
import { Sheet } from './Sheet';

/** One project in a file of its own, to keep or hand over. It does not count as a backup of everything. */
export async function saveProjectFile(p: Project) {
  const made = makeBackup(p);
  if (await download('json', made.text, p.name + ' project')) toast(`${counted(made.count)} saved in one file`);
}
async function backUp() {
  const made = makeBackup();
  if (!(await download('json', made.text, fileName(made.at)))) return openPanel({ name: 'copyBackup', made });
  done(made);
  boardsChanged();
  toast(`${counted(made.count) || 'Nothing'} backed up${damagedNote(made)}`);
}
/** Read again after every change to any board. */
function useStatus() {
  useBoard();
  useUi((s) => s.boards);
  return status();
}
/** Sits at the top of the panel, only when a backup is due. */
export function BackupReminder() {
  const s = useStatus();
  if (!s.due) return null;
  const later = () => {
    write({ quiet: Date.now() + WEEK });
    boardsChanged();
  };
  return (
    <div id="backup-due" className="said">
      <span>{s.at ? `${s.changed} changed since your last backup.` : 'Your boards have never been backed up.'}</span>
      <Button look="act" onClick={backUp}>
        Back up
      </Button>
      <Button look="act" onClick={later}>
        Later
      </Button>
    </div>
  );
}
export function BackupSection() {
  const s = useStatus(),
    [lasting, setLasting] = useState<boolean | null>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setLasting, () => {});
  }, []);
  const keeping = !store.saved
    ? 'This browser is not saving your latest changes. Back up now, before you leave.'
    : 'Boards are kept in this browser only' +
      (lasting === null
        ? '.'
        : lasting
          ? '. It has agreed not to clear them by itself.'
          : ', and it may clear them if space runs low.');
  return (
    <div id="backup">
      <h3>Backup</h3>
      <p>
        {s.at
          ? `Last backup: ${when(s.at)}. ${s.changed ? s.changed + ' changed since.' : 'Nothing has changed since.'}`
          : 'Last backup: never.'}
      </p>
      <p>{keeping}</p>
      <Row>
        <Button look="fill" onClick={backUp}>
          Back up all boards
        </Button>
        <Button onClick={() => openPanel({ name: 'restore', text: '' })}>Restore…</Button>
      </Row>
    </div>
  );
}
export function CopyBackup({ made }: { made: Made }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const stored = () => {
    done(made);
    boardsChanged();
    openPanel({ name: 'boards' });
    toast('Noted as your last backup');
  };
  return (
    <Sheet title="Back up by copying">
      <p>
        The file was not saved, so there is no backup yet. Try again from Boards, or copy the text and keep it in a note
        or message to yourself.
      </p>
      <Code id="f-backup" ref={box} value={made.text} aria-label="Backup text" />
      {damagedNote(made) && <p>{damagedNote(made).slice(2)}.</p>}
      <Row>
        <Button look="fill" onClick={() => copyText(made.text, box.current)}>
          Copy
        </Button>
        <Button onClick={stored}>I have stored it</Button>
      </Row>
    </Sheet>
  );
}
export function Restore({ text: first }: { text: string }) {
  const [text, setText] = useState(first),
    [error, setError] = useState(() => {
      const got = first && readBackup(first);
      return got && 'error' in got ? got.error : '';
    });
  const look = (t: string) => {
    const got = readBackup(t);
    if ('error' in got) setError(got.error);
    else openPanel({ name: 'found', found: got });
  };
  const file = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const t = await f.text();
      setText(t);
      look(t);
    } catch {
      setError('That file could not be opened.');
    }
  };
  return (
    <Sheet title="Restore a backup">
      <Field label="Choose the backup file">
        <input id="f-restore-file" type="file" accept=".json,.txt" onChange={file} />
      </Field>
      <Field label="Or paste its text">
        <TextArea
          id="f-restore"
          className="code"
          value={text}
          placeholder="Paste the backup text here"
          onText={setText}
        />
      </Field>
      <p role="alert" className="bad">
        {error}
      </p>
      <Row>
        <Button look="fill" onClick={() => look(text)}>
          Look inside
        </Button>
      </Row>
    </Sheet>
  );
}

const compared = (i: Item) => {
  const what = i.template ? 'template' : 'board';
  if (i.same) return `Same as the ${what} here`;
  if (!i.mine) return 'Not on this device';
  if (i.newer) return `Newer than the ${what} here`;
  return i.updated === i.mine.updated ? `Differs from the ${what} here` : `The ${what} here is newer`;
};
const grouped = ({ mine, project }: Group) =>
  !mine
    ? 'Not on this device'
    : project.boards.some((b) => !mine.boards.some((m) => m.id === b.id))
      ? 'Adds its boards to the project here'
      : 'Already here';
export function PickBoards({ found }: { found: Found }) {
  const [items, setItems] = useState(found.items),
    [groups, setGroups] = useState(found.groups),
    [kits, setKits] = useState(found.kits),
    [error, setError] = useState(''),
    sets = kits.filter((k) => k.on),
    chosen = items.filter((i) => i.on),
    own = chosen.filter((i) => i.template).length,
    together = groups.filter((g) => g.on).map((g) => g.project),
    chosenText = counted({
      boards: chosen.length - own,
      templates: own,
      projects: together.length,
      starters: sets.length,
    }),
    unread = counted(found.bad);
  const set = (i: Item, patch: Partial<Item>) => setItems(items.map((x) => (x === i ? { ...x, ...patch } : x)));
  const restore = () => {
    const did = restoreBoards(chosen, together, sets, found.pictures);
    if (!did)
      return setError(
        'There is not enough storage in this browser, so nothing was restored and your boards are as they were. Tick fewer boards, or delete some first.',
      );
    const settle = () => {
      // the open board may have been replaced, or be gone after an undo
      const { id } = store.S.board;
      if (!store.dump().some((d) => d.id === id)) openAny();
      else if (did.ids.includes(id)) store.open(id);
      boardsChanged();
    };
    settle();
    openPanel({ name: 'boards' });
    toast(`${chosenText} restored`, 'Undo', () => {
      const ok = did.back();
      settle();
      toast(ok ? 'Restore undone' : 'That could not be undone completely');
    });
  };
  return (
    <Sheet title="Boards in this backup">
      <p>
        {[
          isTime(found.created) && `Made ${when(found.created)}.`,
          unread && `${unread} could not be read and will be left out.`,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
      <ul className="picks">
        {items.map((i, n) => (
          <li key={n}>
            <label>
              <input
                type="checkbox"
                id={'f-tick' + n}
                checked={i.on}
                onChange={(e) => set(i, { on: e.target.checked })}
              />
              <span>
                <b>{i.board.name}</b>
                <small>
                  {i.template && 'Template, '}
                  {many(i.board.blocks.length, 'block')}, {when(i.updated)}
                </small>
                <small>{compared(i)}</small>
                {i.lost > 0 && <small>{many(i.lost, 'unreadable block')} left out</small>}
              </span>
            </label>
            {i.mine && !i.same && (
              <select
                id={'f-how' + n}
                aria-label={`How to restore ${i.board.name}`}
                value={i.how}
                onChange={(e) => set(i, { how: e.target.value as Item['how'], on: true })}
              >
                <option value="both">Keep both</option>
                <option value="replace">{i.newer ? 'Replace the older one here' : 'Replace the one here'}</option>
              </select>
            )}
          </li>
        ))}
        {groups.map((g, n) => (
          <li key={'p' + n}>
            <label>
              <input
                type="checkbox"
                id={'f-group' + n}
                checked={g.on}
                onChange={(e) => setGroups(groups.map((x) => (x === g ? { ...g, on: e.target.checked } : x)))}
              />
              <span>
                <b>{g.project.name}</b>
                <small>Project, {many(g.project.boards.length, 'board')}</small>
                <small>{grouped(g)}</small>
              </span>
            </label>
          </li>
        ))}
        {kits.map((k, n) => (
          <li key={'k' + n}>
            <label>
              <input
                type="checkbox"
                id={'f-kit' + n}
                checked={k.on}
                onChange={(e) => setKits(kits.map((x) => (x === k ? { ...x, on: e.target.checked } : x)))}
              />
              <span>
                <b>{k.starter.name}</b>
                <small>Project template, {many(k.starter.content.length, 'board')}</small>
                <small>
                  {k.same
                    ? 'Same as the one here'
                    : k.taken
                      ? 'Differs from the one here. Keeps both'
                      : 'Not on this device'}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p role="alert" className="bad">
        {error}
      </p>
      <Row>
        <Button look="fill" disabled={!chosenText} onClick={restore}>
          {chosenText ? `Restore ${chosenText}` : 'Nothing ticked'}
        </Button>
        <Button onClick={() => openPanel({ name: 'boards' })}>Cancel</Button>
      </Row>
    </Sheet>
  );
}
