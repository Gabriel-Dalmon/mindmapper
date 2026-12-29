import { useState } from 'react';
import { nameAs, uses, type Named } from '@mindmapper/format';
import { closePanel, openPanel, plural } from '../state/messages';
import { useProject } from '../state/projects';
import { rename } from '../state/rename';
import { boardsOf } from '../state/theme';
import { useBoard, type Panel } from '../state/ui';
import { Button, Field, Row, Segmented, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { useBoards } from '../state/stored';
import { Sheet } from './Sheet';

const TITLE: Record<Named, string> = { kind: 'Rename kind', field: 'Rename field', label: 'Rename label' };
/** Opens that panel. Shown only where the name is used more than once, or it could just be typed over. */
export function RenameButton({ what, name, id, back }: { what: Named; name: string; id: string | null; back: Panel }) {
  return (
    <Button
      className="ic"
      aria-label={`Rename “${name}” everywhere`}
      onClick={() => openPanel({ name: 'rename', what, from: name, id, back })}
    >
      <Icon name="edit" />
    </Button>
  );
}
/** One name for another on the whole board, or in the whole project. */
export function Rename({ what, from, id, to, back }: Extract<Panel, { name: 'rename' }>) {
  useBoard();
  const home = useProject(),
    all = useBoards(),
    [text, setText] = useState(to ?? from),
    [where, setWhere] = useState(id),
    boards = boardsOf(where, all),
    word = what === 'label' ? 'link' : 'block',
    next = nameAs(what, text),
    // a change of capitals alone meets nothing but itself
    taken = next.toLowerCase() !== nameAs(what, from).toLowerCase() ? uses(boards, what, next) : 0;
  const leave = () => (back ? openPanel(back) : closePanel());
  const go = () => {
    if (next && next !== from) rename(where, what, from, next);
    leave();
  };
  return (
    <Sheet title={TITLE[what]}>
      <Field label="Name">
        <TextInput
          id="f-rename"
          value={text}
          autoFocus
          onFocus={(e) => e.target.select()}
          onText={setText}
          onKeyDown={(e) => e.key === 'Enter' && next && go()}
        />
      </Field>
      {home && (
        <Segmented
          label="Where"
          options={[
            ['', 'This board'],
            [home.id, home.name],
          ]}
          value={where ?? ''}
          onPick={(k) => setWhere(k || null)}
        />
      )}
      <p>
        Used by {plural(uses(boards, what, from), word)}.
        {taken > 0 && ` “${next}” is used by ${plural(taken, word)} already, so the two become one.`}
      </p>
      <Row>
        <Button look="fill" disabled={!next} onClick={go}>
          Rename
        </Button>
        <Button onClick={leave}>Cancel</Button>
      </Row>
    </Sheet>
  );
}
