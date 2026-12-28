import { useEffect } from 'react';
import { find, nameOf } from '../core/layout';
import { bendsFrom, isLoose, turned, USUAL, WIDTHS } from '../core/links';
import { change, put } from '../core/store';
import type { Link } from '../core/types';
import { ARROWS, closePanel, jump, linkOf, undoToast } from '../state/actions';
import { edgeOf, revealLink, setVia } from '../state/links';
import { useBoard } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { LinkNames } from './LinkNames';
import { Sheet } from './Sheet';
import { Swatches } from './Swatches';

const THICK = ['Thin', 'Normal', 'Thick', 'Wide'].map((t, i) => [String(WIDTHS[i]), t] as const),
  LINE = [
    ['', 'Solid'],
    ['dashed', 'Dashed'],
    ['dotted', 'Dotted'],
  ] as const,
  BENDS = [
    ['', 'Curved'],
    ['angled', 'Angled'],
  ] as const;

export function EditLink({ id, focus }: { id: string; focus?: boolean }) {
  const board = useBoard(),
    l = board.links.find((x) => x.id === id);
  useEffect(() => queueMicrotask(() => revealLink(id)), [id]); // once the panel has its size
  if (!l) return null;
  /** What is undefined goes, back to how links usually are. */
  const set = (patch: Partial<Link>, key = Object.keys(patch).join() + id) =>
    change((b) => {
      const x = linkOf(b, id);
      Object.assign(x, patch);
      for (const k of Object.keys(patch) as (keyof Link)[]) if (x[k] === undefined) delete x[k];
    }, key);
  const swap = () =>
    change((b) => {
      b.links = b.links.map((x) => (x.id === id ? turned(x) : x));
    });
  const bend = () => {
    const e = edgeOf(id);
    if (!e) return;
    // a clear bend to the side of the middle, to pull from there
    const [a, c] = [e.dots[0], e.dots.at(-1)!],
      s = Math.min(60, Math.hypot(c.x - a.x, c.y - a.y) / 4) / (Math.hypot(c.x - a.x, c.y - a.y) || 1),
      at = { x: (a.x + c.x) / 2 - (c.y - a.y) * s, y: (a.y + c.y) / 2 + (c.x - a.x) * s };
    change((b) => setVia(linkOf(b, id), bendsFrom(e.frame, [[at.x, at.y]])));
  };
  const remove = () => {
    change((b) => {
      b.links = b.links.filter((x) => x.id !== id);
    });
    undoToast(isLoose(l) ? 'Arrow deleted' : 'Link deleted');
  };
  const end = (at: string, sub: string) =>
    find(board, at) ? (
      <ListRow title={nameOf(board, at)} sub={sub} onPick={() => jump(at)} />
    ) : (
      <ListRow title="Not tied to a block" sub={sub} off onPick={() => {}} />
    );
  return (
    <Sheet title={isLoose(l) ? 'Edit arrow' : 'Edit link'}>
      <div className="ends">
        <ul>
          {end(l.from, 'From')}
          {end(l.to, 'To')}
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
      <h3>Look</h3>
      <Swatches
        id={id}
        value={l.color ?? 'plain'}
        plain="var(--ink)"
        onPick={(c, key) => set({ color: c === 'plain' ? undefined : c }, key)}
      />
      <Segmented
        label="Thickness"
        options={THICK}
        value={String(l.width ?? USUAL)}
        onPick={(w) => set({ width: +w === USUAL ? undefined : +w })}
      />
      <Segmented label="Line" options={LINE} value={l.line ?? ''} onPick={(line) => set({ line: line || undefined })} />
      {l.via && (
        <Segmented
          label="Bends"
          options={BENDS}
          value={l.angled ? 'angled' : ''}
          onPick={(a) => set({ angled: a ? true : undefined })}
        />
      )}
      <p>
        On the map, drag a small dot to bend the line
        {l.via ? ', or tap a round one to take that bend out' : ''}. Drag an end to tie it to another block, or to none.
      </p>
      <Row>
        {l.via ? (
          <Button onClick={() => set({ via: undefined, angled: undefined })}>Straighten</Button>
        ) : (
          <Button onClick={bend}>Bend</Button>
        )}
        <Button look="bad" onClick={remove}>
          {isLoose(l) ? 'Delete arrow' : 'Delete link'}
        </Button>
      </Row>
    </Sheet>
  );
}
