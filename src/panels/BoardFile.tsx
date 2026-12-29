import { keepInFile, leaveFile, reviewFile, takeFile, wake, writeBoard, type Filed } from '../state/boardfile';
import { useUi } from '../state/ui';
import { Button, Row } from '../ui/controls';
import { Sheet } from './Sheet';

const ABOUT: Record<Filed['state'], string> = {
  same: 'The board and the file are the same. A change to one changes the other while the board is open.',
  asleep: 'The browser asks again before the file can be read and changed.',
  differs: 'The board and the file have both changed.',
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
  const { name, state } = filed;
  return (
    <Sheet title={name}>
      <p role="status">{ABOUT[state]}</p>
      {state === 'asleep' && (
        <Row>
          <Button look="fill" onClick={() => wake()}>
            Allow
          </Button>
        </Row>
      )}
      {state === 'differs' && (
        <Row>
          <Button look="fill" onClick={reviewFile}>
            Review changes…
          </Button>
          <Button onClick={takeFile}>Use the file</Button>
          <Button onClick={writeBoard}>Use this board</Button>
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
          <Button look="fill" onClick={keepInFile}>
            Choose a file…
          </Button>
        )}
        <Button onClick={leaveFile}>Stop using this file</Button>
      </Row>
    </Sheet>
  );
}
