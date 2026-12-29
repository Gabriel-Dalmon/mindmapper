import { keepInFile, leaveFile, mergeFile, wake, writeBoard } from '../state/boardfile';
import type { Standing } from '../state/filed';
import { writeAgain } from '../state/folder';
import { openPanel } from '../state/messages';
import { S } from '../core/store';
import { useUi } from '../state/ui';
import { Button, Row } from '../ui/controls';
import { Clashes } from './Clashes';
import { Sheet } from './Sheet';

const ABOUT: Record<Standing, string> = {
  same: 'The board and the file are the same. A change to one changes the other.',
  asleep: 'The browser asks again before the file can be read and changed.',
  differs: 'The board and the file both changed the same things. Choose which to keep. Everything else is merged.',
  picture: '',
  empty: 'There is no board in the file any more. The one here is unchanged.',
  lost: 'The file cannot be reached. It may have been moved or deleted. The board here is unchanged.',
};
export function BoardFile() {
  const filed = useUi((s) => s.filed);
  if (!filed)
    return (
      <Sheet title="Board file">
        <p>
          Keeps this board in a file on this device as well, as Markdown or JSON, so that other programs can read and
          change it. Pictures stay in the browser.
        </p>
        <Row>
          <Button look="fill" onClick={keepInFile}>
            Choose a file…
          </Button>
        </Row>
      </Sheet>
    );
  const { name, state, folder, clashes, wants } = filed;
  return (
    <Sheet title={name}>
      <p role="status">
        {state === 'picture' ? `The file names a picture that is not in the folder: ${wants}` : ABOUT[state]}
      </p>
      {state === 'asleep' && (
        <Row>
          <Button look="fill" onClick={() => wake()}>
            Allow
          </Button>
        </Row>
      )}
      {state === 'differs' && clashes && <Clashes clashes={clashes} other="The file" onMerge={mergeFile} />}
      {state === 'picture' && (
        <Row>
          <Button look="fill" onClick={() => mergeFile({ asked: [], theirs: [], without: true })}>
            Go on without it
          </Button>
        </Row>
      )}
      {state === 'empty' && (
        <Row>
          <Button look="fill" onClick={writeBoard}>
            Write this board to it
          </Button>
        </Row>
      )}
      <Row>
        {state === 'lost' && (
          <Button look="fill" onClick={() => (folder ? writeAgain(S.board.id) : keepInFile())}>
            {folder ? 'Write it again' : 'Choose a file…'}
          </Button>
        )}
        {folder ? (
          <Button onClick={() => openPanel({ name: 'folder', id: folder })}>Project folder…</Button>
        ) : (
          <Button onClick={leaveFile}>Stop using this file</Button>
        )}
      </Row>
    </Sheet>
  );
}
