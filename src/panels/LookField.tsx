// How a block looks: its colour, look and picture, and passing that on to every block of its kind.
import { useRef, useState, type ChangeEvent } from 'react';
import { styleKind } from '../core/kinds';
import { must, reflow } from '../core/layout';
import { LOOKS } from '../core/looks';
import { keep, pictureOf, shrink } from '../core/pictures';
import { change, S } from '../core/store';
import { rulesOf } from '../core/theme';
import type { Block, Board, LookName, Project } from '../core/types';
import { toast } from '../state/actions';
import { spread } from '../state/theme';
import { useBoard, useUi } from '../state/ui';
import { Button, Segmented } from '../ui/controls';
import { Styled } from './Styled';
import { Swatches } from './Swatches';

export function LookField({ b }: { b: Block }) {
  const board = useBoard(),
    file = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false);
  const { id } = b,
    kind = b.kind.trim(),
    rules = rulesOf(board),
    usual = rules.look(kind) ?? 'card',
    look = b.look ?? usual,
    picture = pictureOf(b.picture);
  useUi((s) => s.looks); // the project's theme may change
  const alter = (fn: (it: Block, x: Board) => void) =>
    change((x) => {
      fn(must(x, id), x);
      reflow(x, id);
    });
  const follow = (it: Block) => {
    delete it.look;
    delete it.ownColor;
  };
  const pick = (to: LookName) =>
    alter((it) => {
      if (to === usual) delete it.look;
      else it.look = to;
    });
  const all = (to: Project | null) =>
    spread(
      to,
      (t) => styleKind(t, kind, { ...(b.look && { look: b.look }), ...(b.ownColor && { color: b.color }) }),
      (x) => {
        // or the board would go on saying otherwise
        if (to) styleKind(x, kind, { ...(b.look && { look: undefined }), ...(b.ownColor && { color: undefined }) });
        follow(must(x, id));
      },
      `Every “${kind}” ${to ? 'in ' + to.name : 'on this board'} now looks like this`,
    );
  const add = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // the same file may be picked again
    if (!f) return;
    setBusy(true);
    try {
      const made = keep(await shrink(f));
      if (!made) toast('There is not enough storage in this browser for that picture.');
      else if (S.board.id === board.id && S.board.blocks.some((x) => x.id === id)) alter((it) => (it.picture = made));
    } catch {
      toast('This browser cannot read that picture. Try a JPEG or PNG.');
    }
    setBusy(false);
  };
  return (
    <>
      <h3>Look</h3>
      <Swatches
        id={id}
        value={(!b.ownColor && rules.color(kind)) || b.color}
        onPick={(c, key) =>
          change((x) => {
            Object.assign(must(x, id), { color: c, ownColor: true });
          }, key)
        }
      />
      {/* a drawn shape is its own look */}
      {!b.shape && <Segmented label="Look" options={LOOKS} value={look} onPick={pick} />}
      {!b.shape && look !== 'label' && (
        <div className="row picture">
          {picture && <img src={picture} alt="" />}
          <Button disabled={busy} onClick={() => file.current!.click()}>
            {busy ? 'Reading…' : picture ? 'Change picture…' : 'Add picture…'}
          </Button>
          {b.picture && <Button onClick={() => alter((it) => delete it.picture)}>Remove picture</Button>}
          <input id="f-picture" ref={file} type="file" accept="image/*" hidden onChange={add} />
        </div>
      )}
      <Styled
        name={kind}
        own={!!(b.look || b.ownColor)}
        theme={!!(rules.look(kind) || rules.color(kind))}
        onSpread={all}
        onFollow={() => alter(follow)}
      />
    </>
  );
}
