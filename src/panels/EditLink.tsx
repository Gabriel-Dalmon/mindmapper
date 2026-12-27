import { nameOf } from '../core/layout';
import { change, put } from '../core/store';
import type { Link } from '../core/types';
import { ARROWS, closePanel, jump, linkOf, undoToast } from '../state/actions';
import { useBoard } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { LinkNames } from './LinkNames';
import { Sheet } from './Sheet';

export function EditLink({ id, focus }: { id: string; focus?: boolean }) {
  const board = useBoard(),
    l = board.links.find((x) => x.id === id);
  if (!l) return null;
  const set = (patch: Partial<Pick<Link, 'label' | 'dir'>>) =>
    change((b) => void Object.assign(linkOf(b, id), patch), Object.keys(patch).join() + id);
  const swap = () =>
    change((b) => {
      const x = linkOf(b, id);
      [x.from, x.to] = [x.to, x.from];
    });
  const remove = () => {
    change((b) => {
      b.links = b.links.filter((x) => x.id !== id);
    });
    undoToast('Link deleted');
  };
  return (
    <Sheet title="Edit link">
      <div className="ends">
        <ul>
          <ListRow title={nameOf(board, l.from)} sub="From" onPick={() => jump(l.from)} />
          <ListRow title={nameOf(board, l.to)} sub="To" onPick={() => jump(l.to)} />
        </ul>
        <Button onClick={swap}>
          <Icon name="swap" />
          Swap
        </Button>
      </div>
      <Field label="Label">
        <TextInput
          id="f-label"
          value={l.label}
          placeholder="door, married, road…"
          autoFocus={focus}
          onText={(label) => set({ label })}
          onKeyDown={(e) => e.key === 'Enter' && closePanel()}
        />
      </Field>
      <LinkNames value={l.label} onPick={(label) => set({ label })} />
      <div className="cap" id="dir-cap">
        Arrow type
      </div>
      <Segmented
        labelledBy="dir-cap"
        options={ARROWS}
        value={l.dir}
        onPick={(dir) => {
          set({ dir });
          put('blockplan.dir', dir);
        }}
      />
      <Row>
        <Button look="bad" onClick={remove}>
          Delete link
        </Button>
      </Row>
    </Sheet>
  );
}
