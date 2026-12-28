import { useRef, useState } from 'react';
import { nameOf } from '../core/layout';
import { quickAdd } from '../core/quickadd';
import { get, put, S } from '../core/store';
import { centre, fit, middle } from '../map/camera';
import { closePanel, openPanel, plural, select, toast, undoToast } from '../state/actions';
import { startArrow } from '../state/links';
import { startDraw } from '../state/shape';
import { ui } from '../state/ui';
import { Button, Row, TextArea } from '../ui/controls';
import { Sheet } from './Sheet';

const DRAFT = 'blockplan.draft';
export function AddBlocks({ parent }: { parent: string | null }) {
  const [text, setText] = useState(() => get(DRAFT) || ''),
    box = useRef<HTMLTextAreaElement>(null);
  const write = (t: string) => {
    setText(t);
    put(DRAFT, t);
  };
  const add = () => {
    if (!text.trim()) return box.current!.focus();
    const got = quickAdd(text, { root: ui.getState().root, into: parent, centre: middle() });
    if (typeof got === 'string') return toast(got);
    put(DRAFT, '');
    closePanel();
    if (got.placed) {
      select(got.select);
      if (got.select) centre(got.select);
      else fit();
    }
    undoToast(got.count === 1 ? 'Block added' : `${plural(got.count, 'block')} added`);
  };
  const indent = () => {
    const el = box.current!,
      s = el.selectionStart,
      i = el.value.lastIndexOf('\n', s - 1) + 1;
    el.setRangeText('  ', i, i, 'end');
    el.setSelectionRange(s + 2, s + 2);
    el.focus();
    write(el.value);
  };
  return (
    <Sheet title={parent ? `Add inside ${nameOf(S.board, parent)}` : 'Add blocks'}>
      <p>
        One block per line. Indent a line to put it inside the one above. Link two with A -&gt; B: label, or A -- B.
      </p>
      <TextArea
        id="f-add"
        ref={box}
        rows={5}
        autoFocus
        value={text}
        placeholder={'Kitchen\nHall\n  Coat closet\nKitchen -- Hall: door'}
        onText={write}
      />
      <Row>
        <Button look="fill" onClick={add}>
          Add to board
        </Button>
        <Button onClick={indent}>Indent line</Button>
        <Button onClick={() => startDraw(null, parent ?? undefined)}>Draw a shape…</Button>
        {!parent && <Button onClick={startArrow}>Draw an arrow…</Button>}
        <Button onClick={() => openPanel({ name: 'paste', parent })}>Paste anything…</Button>
        {!parent && <Button onClick={() => openPanel({ name: 'insert', into: null })}>Saved board as subgraph…</Button>}
      </Row>
    </Sheet>
  );
}
