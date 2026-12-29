import { useEffect, useRef, type CSSProperties } from 'react';
import { find, kidsOf, hexOf, inkOn, shownFields, listed, grouped, groupName, keyOf } from '@mindmapper/format';
import { endShow, stepShow } from '../state/walking';
import { untitled } from '../state/messages';
import { useThemed, useUi } from '../state/ui';
import { Button } from '../ui/controls';
import { Guarded } from '../ui/Guarded';
import { Picture } from '../ui/Picture';
import { Tagged } from '../ui/Tagged';

/** Presenting: one block at a time, large, without hidden notes or anything to edit. */
export function Show() {
  const show = useUi((s) => s.show);
  return (
    <section id="show" role="dialog" aria-modal="true" aria-label="Presentation" hidden={!show}>
      {show && (
        <Guarded part="show" onClose={endShow}>
          <Slide key={show.at} id={show.ids[show.at]} at={show.at} of={show.ids.length} />
        </Guarded>
      )}
    </section>
  );
}
function Slide({ id, at, of }: { id: string; at: number; of: number }) {
  const board = useThemed(),
    b = find(board, id),
    title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  if (!b) return null;
  const fields = shownFields(board, b).filter((f) => f.value),
    list = grouped(listed(board, b)),
    kids = kidsOf(board, id);
  return (
    <div className="slide" style={{ '--c': hexOf(b.color), '--t': inkOn(b.color) } as CSSProperties}>
      <div className="page here">
        <Picture b={b} />
        {b.kind && <small>{b.kind}</small>}
        <h2 tabIndex={-1} ref={title}>
          {untitled(b)}
        </h2>
        {fields.length > 0 && (
          <dl>
            {fields.map((f) => (
              <div key={f.name}>
                <dt>{f.name}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {b.note && (
          <p>
            <Tagged text={b.note} refs={b.refs} />
          </p>
        )}
        {list.map(({ name, entries }) => (
          <div key={name}>
            {b.list!.group && <h3>{groupName(b.list!, name)}</h3>}
            <ul className="holds">
              {entries.slice(0, 60).map(({ ref, value }) => (
                <li key={keyOf(ref)}>{ref.title + (value && `: ${value}`)}</li>
              ))}
            </ul>
          </div>
        ))}
        {kids.length > 0 && (
          <ul className="holds">
            {kids.map((k) => (
              <li key={k.id}>{untitled(k)}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="foot">
        <Button aria-label="Previous" disabled={!at} onClick={() => stepShow(-1)}>
          ←
        </Button>
        <Button onClick={endShow}>
          {at + 1} of {of}. End
        </Button>
        <Button look="fill" aria-label="Next" disabled={at === of - 1} onClick={() => stepShow(1)}>
          →
        </Button>
      </div>
    </div>
  );
}
