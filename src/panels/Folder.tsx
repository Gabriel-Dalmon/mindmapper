import { boardOf } from '../core/store';
import type { Standing } from '../state/filed';
import { keepInFolder, leaveFolder, takeIn, wakeFolder } from '../state/folder';
import { openPanel, plural } from '../state/messages';
import { showBoard } from '../state/projects';
import { useProjectOf } from '../state/stored';
import { useUi } from '../state/ui';
import { Button, ListRow, Row } from '../ui/controls';
import { Sheet } from './Sheet';

const WAITS: Record<Standing, string> = {
  same: '',
  asleep: '',
  differs: 'The board and the file have both changed',
  empty: 'There is no board in the file any more',
  lost: 'The file is missing',
};
/** A project kept in a folder: how things stand, and what waits for a person. */
export function FolderPanel({ id }: { id: string }) {
  const p = useProjectOf(id),
    folder = useUi((s) => s.folder);
  if (!p) return null;
  if (folder?.project !== id)
    return (
      <Sheet title="Project folder">
        <p>
          Keeps every board of {p.name} in a folder on this device as well, one file each. Other programs can read and
          change them, and a file that is added becomes a board. Files already in the folder are left alone. Pictures go
          into a folder of their own inside it.
        </p>
        <Row>
          <Button look="fill" onClick={() => keepInFolder(id)}>
            Choose a folder…
          </Button>
        </Row>
      </Sheet>
    );
  const { name, state, files, left } = folder,
    waits = [...files].filter(([, f]) => f.state !== 'same');
  return (
    <Sheet title={name}>
      <p role="status">
        {state === 'asleep'
          ? 'The browser asks again before the folder can be read and changed.'
          : state === 'lost'
            ? 'The folder cannot be reached. It may have been moved or deleted. The boards here are unchanged.'
            : waits.length
              ? `${plural(waits.length, 'board')} to look at. The others are the same as their files.`
              : `${plural(files.size, 'board')}, the same as in the folder. A change to one changes the other while the project is open.`}
      </p>
      {state === 'asleep' && (
        <Row>
          <Button look="fill" onClick={() => wakeFolder(id)}>
            Allow
          </Button>
        </Row>
      )}
      {waits.length > 0 && (
        <ul>
          {waits.map(([board, f]) => (
            <ListRow
              key={board}
              title={boardOf(board)?.name ?? f.name}
              sub={WAITS[f.state]}
              onPick={() => {
                showBoard(board);
                openPanel({ name: 'file' });
              }}
            />
          ))}
        </ul>
      )}
      {left.length > 0 && (
        <>
          <h3>Not in the project</h3>
          <ul>
            {left.map((f) => (
              <ListRow
                key={f.name}
                title={f.name}
                sub={f.board ? 'Add as a board' : 'Not a board'}
                off={!f.board}
                onPick={() => takeIn(id, f.name)}
              />
            ))}
          </ul>
        </>
      )}
      <Row>
        {state === 'lost' && (
          <Button look="fill" onClick={() => keepInFolder(id)}>
            Choose a folder…
          </Button>
        )}
        <Button onClick={() => leaveFolder(id)}>Stop using this folder</Button>
      </Row>
    </Sheet>
  );
}
