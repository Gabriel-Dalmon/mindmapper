import { get, put } from '../core/storage';
import { linesToBlocks, readAnything, settleDepth, shiftLine, type Line } from '../core/paste';
import { nameOf } from '@mindmapper/format';
import { addParts } from '../core/quickadd';
import { S } from '../core/store';
import { centre, fit, middle } from '../map/camera';
import { closePanel, openPanel, plural, undoToast } from '../state/messages';
import { select } from '../state/moving';
import { ui } from '../state/ui';
import { Button, Check, Row, TextArea } from '../ui/controls';
import { Sheet } from './Sheet';
import { useRef, useState, type CSSProperties } from 'react';

const DRAFT = 'blockplan.pasted';
/** Any list, table or notes: read as well as it can be, then put right by hand before it is added. */
export function Paste({ parent }: { parent: string | null }) {
  const [text, setText] = useState(() => get(DRAFT) ?? ''),
    [lines, setLines] = useState<Line[] | null>(null),
    box = useRef<HTMLTextAreaElement>(null);
  const write = (t: string) => {
    setText(t);
    put(DRAFT, t);
  };
  if (!lines)
    return (
      <Sheet title={parent ? `Paste inside ${nameOf(S.board, parent)}` : 'Paste text'}>
        <p>Paste a list, a table or notes. You check the blocks before they are added.</p>
        <TextArea
          id="f-paste"
          ref={box}
          rows={7}
          autoFocus
          value={text}
          placeholder={'Actions:\n• Book the hall\n   Owner: Sam\n• Send invitations'}
          onText={write}
        />
        <Row>
          <Button
            look="fill"
            onClick={() => {
              const got = readAnything(text);
              if (got.length) setLines(got);
              else box.current!.focus();
            }}
          >
            Preview
          </Button>
          <Button onClick={() => openPanel({ name: 'add', parent })}>Back</Button>
        </Row>
      </Sheet>
    );
  const at = (i: number, patch: Partial<Line>) =>
      setLines(settleDepth(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))),
    blocks = lines.filter((l, i) => l.on && (l.as === 'block' || !lines.slice(0, i).some((x) => x.on))).length,
    first = lines.findIndex((l) => l.on);
  const add = () => {
    const got = addParts(linesToBlocks(lines), { root: ui.getState().root, into: parent, centre: middle() });
    put(DRAFT, '');
    closePanel();
    select(got.select);
    if (got.select) centre(got.select);
    else fit();
    undoToast(got.count === 1 ? 'Block added' : `${got.count} blocks added`);
  };
  return (
    <Sheet title="Preview">
      <p>Untick what you don’t need. Arrows move a line in or out.</p>
      <Row>
        <Button look="fill" disabled={!blocks} onClick={add}>
          Add {plural(blocks, 'block')}
        </Button>
        <Button onClick={() => setLines(null)}>Edit text</Button>
      </Row>
      <ul className="lines-read">
        {lines.map((l, i) => {
          const note = l.as === 'note' && i !== first,
            about = [l.kind, ...l.fields.map((f) => `${f.name}: ${f.value}`), l.note].filter(Boolean).join(', ');
          return (
            <li key={i} style={{ '--d': Math.min(l.depth, 6) } as CSSProperties} className={note ? 'note' : undefined}>
              <Check id={'f-line-' + i} checked={l.on} onPick={(on) => at(i, { on })}>
                {l.text}
                {about && <small>{about}</small>}
              </Check>
              {i > first && (
                <Button
                  look="act"
                  aria-label={`${note ? 'Make a block of' : 'Make a note of'} ${l.text}`}
                  onClick={() => at(i, { as: note ? 'block' : 'note' })}
                >
                  {note ? 'Note' : 'Block'}
                </Button>
              )}
              {!note && (
                <>
                  <Button
                    look="act"
                    aria-label={`Move ${l.text} out`}
                    disabled={!l.depth}
                    onClick={() => setLines(shiftLine(lines, i, -1))}
                  >
                    ←
                  </Button>
                  <Button
                    look="act"
                    aria-label={`Move ${l.text} in`}
                    disabled={i <= first}
                    onClick={() => setLines(shiftLine(lines, i, 1))}
                  >
                    →
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
