import { useLayoutEffect, useRef, useState } from 'react';
import { must, reflow } from '../core/layout';
import { mentionAt, named, type Place } from '../core/mentions';
import { setRefs, titleOf } from '../core/refs';
import { change } from '../core/store';
import { near } from '../state/refs';
import { useBoard } from '../state/ui';
import { Button, Field, TextArea } from '../ui/controls';

interface Props {
  id: string;
  part: 'note' | 'detail';
  label: string;
  placeholder: string;
  value: string;
}
/** A note. Typing @ and a name offers blocks; picking one makes this block point to it. */
export function NoteField({ id, part, label, placeholder, value }: Props) {
  const el = useRef<HTMLTextAreaElement>(null),
    [caret, setCaret] = useState<number | null>(null),
    put = useRef<number | null>(null),
    at = caret === null ? null : mentionAt(value, caret);
  useLayoutEffect(() => {
    if (put.current === null) return;
    el.current!.setSelectionRange(put.current, put.current);
    put.current = null;
  });
  const write = (text: string) => {
    setCaret(el.current!.selectionStart);
    change((x) => {
      must(x, id)[part] = text;
      reflow(x, id);
    }, part + id);
  };
  const pick = ({ board, b }: Place) => {
    const name = '@' + b.title.trim() + ' ',
      end = caret!;
    put.current = at!.from + name.length;
    setCaret(null);
    change((x) => {
      const it = must(x, id);
      it[part] = value.slice(0, at!.from) + name + value.slice(end).replace(/^ /, '');
      setRefs(it, [...(it.refs ?? []), { board: board.id, block: b.id, title: titleOf(board, b.id)! }]);
      reflow(x, id);
    });
  };
  return (
    <>
      <Field label={label}>
        <TextArea
          id={'f-' + part}
          ref={el}
          value={value}
          placeholder={placeholder}
          onText={write}
          onBlur={() => setCaret(null)}
        />
      </Field>
      {at && <Mentions query={at.query} but={id} onPick={pick} />}
    </>
  );
}
/** The boards are read once for each @, because that is slow. */
function Mentions({ query, but, onPick }: { query: string; but: string; onPick: (p: Place) => void }) {
  const here = useBoard().id,
    [boards] = useState(() => near()),
    found = named(boards, query, { board: here, block: but });
  if (!found.length) return null;
  return (
    <div className="row chips mentions" role="group" aria-label="Blocks to mention">
      {found.map((p) => (
        <Button key={p.board.id + '/' + p.b.id} typing onClick={() => onPick(p)}>
          {p.b.title}
          {p.board.id !== here && <small>{p.board.name}</small>}
        </Button>
      ))}
    </div>
  );
}
