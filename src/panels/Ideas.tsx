// Quick capture: ideas go into the board's inbox now and get a place later.
import { get, put } from '../core/storage';
import { find, kidsOf, nameOf } from '@mindmapper/format';
import { change, giveIdea, list, S, undo } from '../core/store';
import { isEnter } from '../dom';
import { closePanel, openPanel, plural, toast, undoToast } from '../state/messages';
import { nextIdea, placeIdea, sortIdeas } from '../state/inbox';
import { ui, useBoard, useUi } from '../state/ui';
import { Button, ListRow, Row, Segmented, TextInput } from '../ui/controls';
import { Sheet } from './Sheet';
import { useMemo, useRef, useState } from 'react';

const DRAFT = 'blockplan.idea';
const drop = (at: number) => change((b) => void b.inbox.splice(at, 1));

export function Capture() {
  const { inbox } = useBoard(),
    [text, setText] = useState(() => get(DRAFT) || ''),
    input = useRef<HTMLInputElement>(null);
  const write = (t: string) => {
    setText(t);
    put(DRAFT, t);
  };
  const keep = (t: string) => {
    const got = t
      .split('\n')
      .map((x) => x.replace(/^\s*[-*] /, '').trim())
      .filter(Boolean);
    if (got.length) {
      change((b) => void b.inbox.unshift(...got.reverse()));
      write('');
    }
    input.current!.focus();
  };
  return (
    <Sheet title="Quick capture">
      <div className="line">
        <TextInput
          id="f-idea"
          ref={input}
          autoFocus
          value={text}
          placeholder="Write an idea"
          enterKeyHint="done"
          aria-label="New idea"
          onText={write}
          onKeyDown={(e) => {
            if (!isEnter(e)) return;
            e.preventDefault();
            keep(text);
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData('text');
            if (!t.trim().includes('\n')) return;
            e.preventDefault();
            keep(text + '\n' + t);
          }}
        />
        <Button look="fill" typing onClick={() => keep(text)}>
          Keep
        </Button>
      </div>
      <Row>
        <Button look="fill" hidden={!inbox.length} onClick={() => sortIdeas(0)}>
          Sort {plural(inbox.length, 'idea')}
        </Button>
      </Row>
      <ul>
        {inbox.map((t, i) => (
          <ListRow key={i} title={t} onPick={() => sortIdeas(i)}>
            <Button
              look="act"
              onClick={() => {
                drop(i);
                undoToast('Idea removed');
              }}
            >
              Remove
            </Button>
          </ListRow>
        ))}
        {!inbox.length && (
          <li>
            <p>No ideas yet. Save them here and sort them later.</p>
          </li>
        )}
      </ul>
    </Sheet>
  );
}

const FILE_AS = [
  ['block', 'New block'],
  ['note', 'Add to a note'],
] as const;
let recent: string[] = []; // where ideas went last, offered first
const remember = (id: string) => {
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 5);
};
export function SortIdeas({ at, said }: { at: number; said?: string }) {
  const board = useBoard(),
    filing = useUi((s) => s.filing),
    n = board.inbox.length;
  if (!n) return null;
  const i = Math.min(at, n - 1);
  const spots = [
    ...new Set([
      ...recent,
      ...board.blocks.filter((b) => b.graph || kidsOf(board, b.id).length).map((b) => b.id),
      ...board.blocks.map((b) => b.id),
    ]),
  ]
    .filter((id) => find(board, id))
    .slice(0, 30);
  const file = (id: string) => {
    remember(id);
    placeIdea(i, filing, id);
  };
  return (
    <Sheet title={`Sort ideas, ${n} left`}>
      <TextInput
        id="f-sort"
        className="idea"
        value={board.inbox[i]}
        aria-label="Idea"
        onText={(t) =>
          change((b) => {
            b.inbox[i] = t;
          }, 'idea' + i)
        }
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <Segmented
        label="Add as"
        options={FILE_AS}
        value={filing}
        onPick={(filing) => {
          ui.setState({ filing });
          openPanel({ name: 'sort', at: i });
        }}
      />
      {said ? (
        <div className="said" role="status">
          <span>{said}</span>
          <Button
            look="act"
            onClick={() => {
              undo();
              openPanel({ name: 'sort', at: i });
            }}
          >
            Undo
          </Button>
        </div>
      ) : (
        <p>
          {filing === 'block'
            ? 'Tap the map to place it, or a block to put it inside.'
            : 'Tap a block to add it to its note.'}
        </p>
      )}
      <div className="row chips">
        {spots.map((id) => (
          <Button key={id} onClick={() => file(id)}>
            {nameOf(board, id)}
          </Button>
        ))}
      </div>
      <Row>
        {n > 1 && <Button onClick={() => openPanel({ name: 'sort', at: (i + 1) % n })}>Skip</Button>}
        <Button onClick={() => openPanel({ name: 'send', at: i })}>Other board…</Button>
        <Button
          look="bad"
          onClick={() => {
            drop(i);
            nextIdea(i, 'Idea removed');
          }}
        >
          Remove
        </Button>
      </Row>
    </Sheet>
  );
}

export function SendIdea({ at }: { at: number }) {
  const all = useMemo(() => list().filter((b) => b.id !== S.board.id), []),
    text = useBoard().inbox[at] ?? '';
  const send = (id: string, name: string) => {
    if (!text.trim() || !giveIdea(id, text)) return toast('This idea could not be moved');
    drop(at);
    if (S.board.inbox.length) sortIdeas(Math.min(at, S.board.inbox.length - 1));
    else closePanel();
    toast(`Moved to ${name}`);
  };
  return (
    <Sheet title="Move idea to a board">
      <p>{all.length ? `“${text}” goes to that board's inbox.` : 'There is no other board yet.'}</p>
      <ul>
        {all.map((b) => (
          <ListRow
            key={b.id}
            title={b.name}
            sub={b.inbox.length ? plural(b.inbox.length, 'idea') + ' waiting' : ''}
            onPick={() => send(b.id, b.name)}
          />
        ))}
      </ul>
    </Sheet>
  );
}
