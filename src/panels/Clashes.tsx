import { useState } from 'react';
import type { Clash } from '@mindmapper/format';
import type { Choice } from '../state/filed';
import { Button, Row } from '../ui/controls';

/** What two versions of a board both changed, each to choose. The board's own is chosen at first. */
export function Clashes({
  clashes,
  other,
  onMerge,
}: {
  clashes: Clash[];
  other: string;
  onMerge: (c: Choice) => unknown;
}) {
  const [theirs, setTheirs] = useState<ReadonlySet<string>>(new Set());
  const all = clashes.every((c) => theirs.has(c.key));
  const choose = (key: string, on: boolean) => {
    const now = new Set(theirs);
    if (on) now.add(key);
    else now.delete(key);
    setTheirs(now);
  };
  return (
    <>
      {clashes.map(({ key, title, what, here, there }) => (
        <div key={key} className="clash" role="group" aria-label={`${title}, ${what}`}>
          <h3>
            {title}: {what}
          </h3>
          {(
            [
              ['This board', here, false],
              [other, there, true],
            ] as const
          ).map(([name, value, on]) => (
            <Button key={name} aria-pressed={theirs.has(key) === on} onClick={() => choose(key, on)}>
              <small>{name}</small>
              <span>{value || 'Nothing'}</span>
            </Button>
          ))}
        </div>
      ))}
      <Row>
        <Button
          look="fill"
          onClick={() =>
            onMerge({
              asked: clashes.map((c) => c.key),
              theirs: clashes.map((c) => c.key).filter((k) => theirs.has(k)),
            })
          }
        >
          Merge
        </Button>
        {clashes.length > 1 && (
          <Button onClick={() => setTheirs(new Set(all ? [] : clashes.map((c) => c.key)))}>
            {all ? 'This board for all' : `${other} for all`}
          </Button>
        )}
      </Row>
    </>
  );
}
