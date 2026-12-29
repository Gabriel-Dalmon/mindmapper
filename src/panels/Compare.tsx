import { sideBySide } from '../core/compare';
import { find } from '../core/tree';
import { hexOf, inkOn } from '../core/palette';
import type { Block } from '../core/types';
import { copyText } from '../state/files';
import { jump } from '../state/moving';
import { openPanel, untitled } from '../state/messages';
import { useThemed } from '../state/ui';
import { Button, Row } from '../ui/controls';
import type { CSSProperties } from 'react';
import { BlockPicker } from './BlockPicker';
import { Sheet } from './Sheet';

const MOST = 3; // more do not fit beside each other on a phone
/** Two or three blocks side by side, with their fields lined up. */
export function Compare({ id, also, adding }: { id: string; also: string[]; adding?: boolean }) {
  const board = useThemed(),
    blocks = [id, ...also].map((x) => find(board, x)).filter((b): b is Block => !!b),
    rest = blocks.slice(1).map((b) => b.id);
  if (!blocks.length) return null;
  if (adding || blocks.length < 2)
    return (
      <Sheet title="Compare">
        <p>{blocks.map(untitled).join(' and ')} with:</p>
        <BlockPicker
          but={blocks.map((b) => b.id)}
          near={blocks[0].kind}
          onPick={(b) => openPanel({ name: 'compare', id, also: [...rest, b.id] })}
        />
      </Sheet>
    );
  const rows = sideBySide(board, blocks),
    cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, '<br>'),
    line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`,
    text = [
      line(['', ...blocks.map(untitled)]),
      line(['---', ...blocks.map(() => '---')]),
      ...rows.map((r) => line([r.name, ...r.values])),
    ].join('\n');
  return (
    <Sheet title="Compare">
      <table className="compare">
        <thead>
          <tr>
            {blocks.map((b) => (
              <th key={b.id} scope="col" style={{ '--c': hexOf(b.color), '--t': inkOn(b.color) } as CSSProperties}>
                <Button onClick={() => jump(b.id)}>{untitled(b)}</Button>
              </th>
            ))}
          </tr>
        </thead>
        {rows.map((r) => (
          <tbody key={r.name} className={r.differs ? 'differs' : undefined}>
            <tr>
              <th scope="rowgroup" colSpan={blocks.length}>
                {r.name}
                {!r.differs && <small> same</small>}
              </th>
            </tr>
            <tr>
              {r.values.map((v, i) => (
                <td key={blocks[i].id}>{v || '–'}</td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
      <Row>
        {blocks.length < MOST && (
          <Button onClick={() => openPanel({ name: 'compare', id, also: rest, adding: true })}>Add a third</Button>
        )}
        <Button onClick={() => openPanel({ name: 'compare', id, also: [] })}>Other blocks</Button>
        <Button onClick={() => copyText(text)}>Copy as a table</Button>
      </Row>
    </Sheet>
  );
}
