import { useRef, useState } from 'react';
import { allRows, kindsOf } from '../core/blocklist';
import { boardsIn, project } from '../core/projects';
import { S } from '../core/store';
import { isEnter } from '../dom';
import { addBlock, useList } from '../views/list';
import { Button, Chips, Field, Row, TextInput } from '../ui/controls';
import { useBoards } from './Search';
import { Sheet } from './Sheet';

/** New blocks from a project's list, one after another, on any of its boards. */
export function AddRow({ id }: { id: string }) {
  const p = project(id),
    all = useBoards(),
    boards = p ? boardsIn(p, all) : [],
    [picked, setPicked] = useState(useList.getState().last || S.board.id),
    board = boards.find((b) => b.id === picked) ?? boards[0],
    [kind, setKind] = useState(useList.getState().kind ?? ''),
    [name, setName] = useState(''),
    [said, setSaid] = useState(''),
    el = useRef<HTMLInputElement>(null);
  if (!p) return null;
  if (!board)
    return (
      <Sheet title="Add block">
        <p>This project has no boards yet. Add one on its map first.</p>
      </Sheet>
    );
  const add = () => {
    el.current!.focus();
    if (!name.trim()) return;
    if (!addBlock(board.id, name, kind)) return;
    setSaid(`${name.trim()} added to ${board.name}`);
    setName('');
  };
  return (
    <Sheet title="Add block">
      <Field label="Name">
        <TextInput
          id="f-row"
          ref={el}
          autoFocus
          value={name}
          enterKeyHint="next"
          onText={setName}
          onKeyDown={(e) => {
            if (!isEnter(e)) return;
            e.preventDefault();
            add();
          }}
        />
      </Field>
      <Field label="Kind">
        <TextInput id="f-row-kind" value={kind} placeholder="room, person, street…" onText={setKind} />
      </Field>
      <Chips typing items={kindsOf(allRows(p, all)).filter((k) => k !== kind)} onPick={setKind} />
      <Field label="Board">
        <select id="f-row-board" value={board.id} onChange={(e) => setPicked(e.target.value)}>
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Row>
        <Button look="fill" typing onClick={add}>
          Add
        </Button>
      </Row>
      <p role="status">
        {said || 'It goes below everything else on that board. Enter adds it and waits for the next.'}
      </p>
    </Sheet>
  );
}
