import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addRelated, sourceOf, type Relation } from '../core/chain';
import { find, nameOf, rootOf } from '@mindmapper/format';
import { S } from '../core/store';
import { isEnter } from '../dom';
import { centre } from '../map/camera';
import { addLink } from '../state/edits';
import { closePanel } from '../state/messages';
import { select } from '../state/moving';
import { ui, useBoard } from '../state/ui';
import { Button, Segmented, TextInput } from '../ui/controls';
import { LinkNames } from './LinkNames';
import { Sheet } from './Sheet';

const RELATIONS: [Relation, string][] = [
  ['next', '→ Next'],
  ['beside', '+ Beside'],
  ['inside', '/ Inside'],
];
const SIGN: Record<Relation, string> = { next: '→', beside: '+', inside: '/' };
/** A step of the chain, with what to return to when it is undone. */
interface Step {
  id: string;
  at: string;
  last: string;
  sign: string;
}
/** Typing a chain: every Enter adds a block related to the last one, and the keyboard stays open. */
export function NextBlocks({ start }: { start: string }) {
  const board = useBoard(),
    [chain, setChain] = useState({ made: [] as Step[], at: start, last: start }),
    [rel, setRel] = useState<Relation>('next'),
    [label, setLabel] = useState(''),
    [draft, setDraft] = useState(''),
    input = useRef<HTMLInputElement>(null),
    path = useRef<HTMLDivElement>(null);
  // An undo may have removed the newest blocks: step back with it.
  let { made, at, last } = chain;
  while (made.length && !find(board, last)) {
    ({ at, last } = made.at(-1)!);
    made = made.slice(0, -1);
  }
  if (made !== chain.made) setChain({ made, at, last });

  useEffect(() => {
    ui.setState({ root: rootOf(S.board, last) });
    select(last);
  }, [last]);
  useLayoutEffect(() => {
    path.current!.scrollLeft = 1e5;
  });
  const enter = () => {
    const title = draft.trim();
    if (!title) return closePanel();
    const id = addRelated(at, rel, title, label, addLink),
      again = rel === 'inside' && made.at(-1)?.id === last && find(S.board, last)?.parent === at, // beside the first child, not in it
      step = { id, at, last, sign: again ? '+' : SIGN[rel] };
    setChain({ made: [...made, step], at: rel === 'inside' ? at : id, last: id });
    setDraft('');
    ui.setState({ root: rootOf(S.board, id) });
    select(id);
    centre(id);
    input.current!.focus();
  };
  const relate = (to: Relation) => {
    if ((rel === 'inside') !== (to === 'inside')) setChain({ made, at: last, last });
    setRel(to);
  };
  const linked = rel === 'next' || (rel === 'beside' && sourceOf(board, at));
  return (
    <Sheet title="Add in a row">
      <div className="chain" aria-live="polite" ref={path}>
        <span>{nameOf(board, start)}</span>
        {made.flatMap((m) => [
          <i key={m.id + 'sign'}>{m.sign}</i>,
          m.id === last ? <b key={m.id}>{nameOf(board, m.id)}</b> : <span key={m.id}>{nameOf(board, m.id)}</span>,
        ])}
      </div>
      <div className="line">
        <TextInput
          id="f-next"
          ref={input}
          autoFocus
          value={draft}
          placeholder={rel === 'inside' ? `Goes inside ${nameOf(board, at)}` : 'Name, then Enter'}
          enterKeyHint="next"
          aria-label="Name of the new block"
          onText={setDraft}
          onKeyDown={(e) => {
            if (!isEnter(e)) return;
            e.preventDefault();
            enter();
          }}
        />
        <Button look="fill" typing onClick={() => (draft.trim() ? enter() : input.current!.focus())}>
          Add
        </Button>
      </div>
      <Segmented label="How it relates" options={RELATIONS} value={rel} onPick={relate} typing />
      {linked && (
        <div>
          <TextInput
            id="f-via"
            value={label}
            placeholder="Link name (optional)"
            enterKeyHint="next"
            aria-label="Link name"
            onText={setLabel}
            onKeyDown={(e) => {
              if (!isEnter(e)) return;
              e.preventDefault();
              input.current!.focus();
            }}
          />
          <LinkNames value={label} onPick={(n) => setLabel(label === n ? '' : n)} />
        </div>
      )}
    </Sheet>
  );
}
