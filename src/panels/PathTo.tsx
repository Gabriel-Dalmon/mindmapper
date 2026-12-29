import { nameOf } from '../core/tree';
import { pathBetween } from '../core/path';
import { fit } from '../map/camera';
import { jump } from '../state/moving';
import { openPanel, plural } from '../state/messages';
import { useBoard } from '../state/ui';
import { Button, Check, ListRow, Row } from '../ui/controls';
import { BlockPicker } from './BlockPicker';
import { Sheet } from './Sheet';

/** The shortest way from one block to another. The map shows it too while this is open. */
export function PathTo({ id, to, arrows }: { id: string; to?: string; arrows?: boolean }) {
  const board = useBoard();
  if (!to)
    return (
      <Sheet title="Find a path">
        <p>From {nameOf(board, id)} to:</p>
        <BlockPicker
          but={[id]}
          onPick={(b) => {
            openPanel({ name: 'path', id, to: b.id });
            fit();
          }}
        />
      </Sheet>
    );
  const way = pathBetween(board, id, to, arrows);
  return (
    <Sheet title="Path">
      <p>
        {nameOf(board, id)} to {nameOf(board, to)}:{' '}
        {way ? plural(way.length - 1, 'step') : arrows ? 'no way along the arrows' : 'not connected'}.
      </p>
      <Check id="f-arrows" checked={!!arrows} onPick={(on) => openPanel({ name: 'path', id, to, arrows: on })}>
        Only follow arrows forwards
      </Check>
      {way && (
        <ol className="way">
          {way.map((leg) => (
            <ListRow key={leg.id} title={nameOf(board, leg.id)} sub={leg.how} onPick={() => jump(leg.id)} />
          ))}
        </ol>
      )}
      <Row>
        <Button onClick={() => openPanel({ name: 'path', id: to, to: id, arrows })}>Other way round</Button>
        <Button onClick={() => openPanel({ name: 'path', id })}>Another block</Button>
      </Row>
    </Sheet>
  );
}
