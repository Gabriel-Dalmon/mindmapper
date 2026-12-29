import { useState, type ChangeEvent } from 'react';
import { readBackup } from '../core/backup';
import {
  isBackup,
  GUIDE,
  parse,
  setPattern,
  styleLink,
  isEmpty,
  readTheme,
  readProject,
  type ProjectText,
  type Parsed,
} from '@mindmapper/format';
import { apply, compare, type Difference } from '@mindmapper/layout';
import { withPatterns } from '../core/projects';
import { change } from '../core/store';
import { closePanel, openPanel, toast, undoToast } from '../state/messages';
import { copyText } from '../state/files';
import { currentProject, saveProject, startBoard } from '../state/projects';
import { writeBoard } from '../state/boardfile';
import { ui, useBoard, type Panel } from '../state/ui';
import { Button, Check, Field, Row, TextArea } from '../ui/controls';
import { Sheet } from './Sheet';

let draft = ''; // kept until it is used, so Back returns to it

export function Import() {
  const [text, setText] = useState(draft),
    board = useBoard();
  const type = (t: string) => {
    draft = t;
    setText(t);
  };
  const read = (): Parsed | undefined => {
    if (isBackup(text)) {
      const got = readBackup(text);
      openPanel('error' in got ? { name: 'restore', text } : { name: 'found', found: got });
      return;
    }
    const theme = readTheme(text);
    if (theme) {
      if (isEmpty(theme)) toast('This theme is empty.');
      else openPanel({ name: 'useTheme', id: null, got: theme });
      return;
    }
    const whole = readProject(text);
    if (whole) {
      openPanel({ name: 'importProject', got: whole });
      return;
    }
    try {
      const d = parse(text);
      if (d.blocks.length || d.inbox.length) return d;
    } catch {}
    toast('No blocks found. Paste Markdown or JSON.');
    return;
  };
  const openNew = () => {
    const d = read();
    if (!d) return;
    draft = '';
    closePanel();
    startBoard(d);
  };
  const update = () => {
    const inc = read();
    if (!inc) return;
    if (compare(withPatterns(board), inc).items.length) openPanel({ name: 'review', inc });
    else toast('No changes found');
  };
  const file = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) type(await f.text());
  };
  return (
    <Sheet title="Import">
      <p>Paste Markdown or JSON, such as an AI’s reply.</p>
      <TextArea
        id="f-import"
        className="code"
        value={text}
        placeholder={'# My plan\n- Hall\n  size: 4x5 m\n- Kitchen\n- Hall -- Kitchen: door'}
        onText={type}
      />
      <Row>
        <Button look="fill" onClick={openNew}>
          Open as new board
        </Button>
        <Button onClick={update}>Update this board…</Button>
      </Row>
      <p>You review the changes before an update.</p>
      <Field label="Or open a file">
        <input id="f-file" type="file" accept=".md,.json,.txt" onChange={file} />
      </Field>
      <h3>Write a board with AI</h3>
      <p>Paste the instructions into an AI chat, then say what you want.</p>
      <Row>
        <Button onClick={() => copyText(GUIDE)}>Copy instructions</Button>
      </Row>
    </Sheet>
  );
}

type Group = Difference['group'];
const GROUPS: [Group, string, string?][] = [
  ['added', 'New'],
  ['changed', 'Changed'],
  ['removed', 'Not in the import', 'Tick what to delete.'],
];
/** Every difference between the board and an import, each to accept or not. */
export function Review({ inc, from, file }: { inc: Parsed; from?: ProjectText; file?: boolean }) {
  const board = useBoard(),
    [seen, setSeen] = useState(() => ({ board, plan: compare(withPatterns(board), inc) }));
  if (seen.board !== board) setSeen({ board, plan: compare(withPatterns(board), inc) }); // the board changed underneath, by an undo for example
  const { plan } = seen,
    n = plan.items.filter((i) => i.on).length;
  const tick = (which: (i: Difference) => boolean, on: boolean) =>
    setSeen({ board, plan: { ...plan, items: plan.items.map((i) => (which(i) ? { ...i, on } : i)) } });
  const accept = () => {
    if (!from && !file) draft = '';
    ui.setState({ panel: null, link: null });
    change((b) => apply(b, plan));
    const home = currentProject(),
      kinds = plan.items.flatMap((i) => (i.on && i.what === 'kind' ? [i.kind] : [])),
      styles = plan.items.flatMap((i) => (i.on && i.what === 'linkStyle' ? [i.style] : []));
    if (home && kinds.length + styles.length) {
      for (const k of kinds) setPattern(home, k);
      for (const s of styles) styleLink(home, s.name, s);
      saveProject(home);
    }
    if (from) openPanel({ name: 'importProject', got: from });
    if (file) void writeBoard();
    undoToast('Board updated');
  };
  const back = (): Panel => (from ? { name: 'importProject', got: from } : { name: file ? 'file' : 'import' });
  return (
    <Sheet title="Review changes">
      <Row>
        <Button look="fill" disabled={!n} onClick={accept}>
          Accept {n} change{n === 1 ? '' : 's'}
        </Button>
        <Button onClick={() => openPanel(back())}>Back</Button>
      </Row>
      {GROUPS.map(([key, title, about]) => {
        const list = plan.items.filter((i) => i.group === key),
          all = list.every((i) => i.on);
        if (!list.length) return null;
        return (
          <div key={key}>
            <div className="grp">
              <h3>
                {title} ({list.length})
              </h3>
              <Button onClick={() => tick((i) => i.group === key, !all)}>{all ? 'Untick all' : 'Tick all'}</Button>
            </div>
            {about && <p>{about}</p>}
            <ul>
              {list.map((i, k) => (
                <li key={k}>
                  <Check id={`f-${key}-${k}`} checked={i.on} onPick={(on) => tick((x) => x === i, on)}>
                    {i.title}
                    {i.sub && <small>{i.sub}</small>}
                  </Check>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Sheet>
  );
}
