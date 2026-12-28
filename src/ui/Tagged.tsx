import { tagged } from '../core/tags';
import type { Ref } from '../core/types';
import { Button } from './controls';

/** A note with the @names in it. Without `onPick` they only stand out. */
export const Tagged = ({ text, refs, onPick }: { text: string; refs?: Ref[]; onPick?: (r: Ref) => void }) =>
  tagged(text, refs).map((p, i) =>
    typeof p === 'string' ? (
      p
    ) : onPick ? (
      <Button key={i} className="tag" onClick={() => onPick(p.ref)}>
        {p.text}
      </Button>
    ) : (
      <b key={i} className="tag">
        {p.text}
      </b>
    ),
  );
