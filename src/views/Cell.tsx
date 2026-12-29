import { low } from '../core/words';
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { textOf, valueOf, type Column } from '../core/cells';
import type { Block } from '../core/types';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';
import { addBelow, endEdit, indent, nextCell, outdent, startEdit, type, useView, type Edit } from './state';

interface Props {
  b: Block;
  col: Column;
  label: string;
}
/** One value: text until it is tapped, then a box to type in. */
export function Cell({ b, col, label }: Props) {
  const board = useBoard(),
    edit = useView((s) => (s.edit?.id === b.id && low(s.edit.col) === low(col) ? s.edit : null)),
    v = valueOf(board, b, col);
  const shown = textOf(board, b, col);
  if (edit) return <Editor edit={edit} label={label} value={v} />;
  return (
    <Button
      className={v ? 'vname' : 'vname none'}
      aria-label={`${label}: ${shown || 'empty'}. Edit`}
      onClick={() => startEdit(b.id, col)}
    >
      {shown || (col === 'title' ? 'Untitled' : '\u00a0')}
    </Button>
  );
}
function Editor({ edit, label, value }: { edit: Edit; label: string; value: string }) {
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null),
    table = useView((s) => s.tab === 'table'),
    { id, col } = edit;
  useLayoutEffect(() => {
    const it = el.current!;
    it.focus({ preventScroll: true });
    it.setSelectionRange(it.value.length, it.value.length);
    it.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);
  // Leaving by a tap elsewhere ends the edit, but only after that tap has done its work.
  const left = () =>
    setTimeout(() => {
      const it = el.current;
      if (it && useView.getState().edit === edit && document.activeElement !== it && document.hasFocus()) endEdit();
    }, 0);
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Tab')) return;
    e.preventDefault();
    if (e.key === 'Tab') {
      if (table) nextCell(edit, e.shiftKey ? -1 : 1, 0);
      else (e.shiftKey ? outdent : indent)(id, true);
    } else if (table) nextCell(edit, 0, 1);
    else if (useView.getState().query || !value.trim()) endEdit();
    else addBelow(id);
  };
  const props = {
    className: 'vedit',
    ref: el,
    value,
    'aria-label': label,
    autoComplete: 'off',
    enterKeyHint: 'next',
    placeholder: col === 'title' ? 'Name' : '',
    onChange: (e: { target: { value: string } }) => type(edit, e.target.value),
    onBlur: left,
    onKeyDown: key,
  } as const;
  return col === 'title' && !table ? <textarea rows={1} {...props} /> : <input {...props} />;
}
