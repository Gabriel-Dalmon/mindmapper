import { useRef, useState } from 'react';
import { report } from '../core/guard';
import { S } from '../core/store';
import { copyText } from '../state/actions';
import { Button, Code, Row } from '../ui/controls';
import { Sheet } from './Sheet';

export function Problem() {
  const [text] = useState(() => report(S.board)),
    box = useRef<HTMLTextAreaElement>(null);
  return (
    <Sheet title="Report a problem">
      <p>
        If the app stopped responding, copy this and send it to whoever helps you with it. It lists recent taps and
        technical details, not what you wrote on your boards.
      </p>
      <Row>
        <Button look="fill" onClick={() => copyText(text, box.current)}>
          Copy report
        </Button>
      </Row>
      <Code id="f-report" ref={box} value={text} aria-label="Problem report" />
    </Sheet>
  );
}
