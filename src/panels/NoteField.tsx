import { useLayoutEffect, useRef, useState } from 'react';
import { find, must } from '../core/tree';
import { reflow } from '../core/spacing';
import { mentionAt, named, type Place } from '../core/mentions';
import { keyOf, setRefs, titleOf } from '../core/refs';
import { kept, refsIn, TAG } from '../core/tags';
import { change } from '../core/store';
import { visit } from '../state/moving';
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
    leads = refsIn(value, find(useBoard(), id)?.refs),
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
      const it = must(x, id),
        refs = kept(it, { note: it.note, detail: it.detail, [part]: text });
      it[part] = text;
      setRefs(it, refs); // a name taken out of the text takes its pointer along
      reflow(x, id);
    }, part + id);
  };
  const pick = ({ board, b }: Place) => {
    const name = TAG + b.title.replace(/\s+/g, ' ').trim() + ' ',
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
      {!at && leads.length > 0 && (
        <div className="row chips" role="group" aria-label={`Named in the ${label.toLowerCase()}`}>
          {leads.map((r) => (
            <Button key={keyOf(r)} onClick={() => visit(r)}>
              →{' '}
              {r.title
                .split(' / ')
                .slice(r.block ? 1 : 0)
                .join(' / ')}
            </Button>
          ))}
        </div>
      )}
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
