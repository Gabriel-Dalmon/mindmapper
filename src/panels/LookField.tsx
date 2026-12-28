// How a block looks: its look and its picture, and passing the look on to every block of its kind.
import { useRef, useState, type ChangeEvent } from 'react';
import { patternOf, setKindLook } from '../core/kinds';
import { must, reflow, settle } from '../core/layout';
import { kindKey, kindLooks, LOOKS } from '../core/looks';
import { keep, pictureOf, shrink } from '../core/pictures';
import { boardsIn, patterns, project } from '../core/projects';
import { change, edit, list, S } from '../core/store';
import type { Block, Board, LookName, Project } from '../core/types';
import { toast, undoToast } from '../state/actions';
import { saveProject, useProject } from '../state/projects';
import { useBoard } from '../state/ui';
import { Button, Segmented } from '../ui/controls';

const alike = (kind: string) => (b: Block) => kindKey(b.kind) === kindKey(kind);
/** Makes room on the other boards of a project where this kind now takes more. */
function makeRoom(p: Project, kind: string) {
  for (const b of boardsIn(p, list())) if (b.id !== S.board.id && b.blocks.some(alike(kind))) edit(b.id, settle);
}

export function LookField({ b }: { b: Block }) {
  const board = useBoard(),
    home = useProject(),
    file = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false);
  if (b.shape) return null; // a drawn shape is its own look
  const { id } = b,
    kind = b.kind.trim(),
    usual = kindLooks(board)(kind),
    look = b.look ?? usual,
    picture = pictureOf(b.picture),
    said = `“${kind}”`;
  const alter = (fn: (it: Block, x: Board) => void) =>
    change((x) => {
      fn(must(x, id), x);
      reflow(x, id);
    });
  const pick = (to: LookName) =>
    alter((it) => {
      if (to === usual) delete it.look;
      else it.look = to;
    });
  const onBoard = () => {
    change((x) => {
      setKindLook(x, kind, look);
      delete must(x, id).look;
      settle(x);
    });
    undoToast(`Every ${said} on this board now looks like this`);
  };
  const inProject = () => {
    const was = home!.kinds,
      next = structuredClone(home!);
    setKindLook(next, kind, look);
    saveProject(next);
    change((x) => {
      if (patternOf(x, kind)?.look) setKindLook(x, kind, undefined); // or the board would go on saying otherwise
      delete must(x, id).look;
      settle(x);
    });
    makeRoom(next, kind);
    toast(`Every ${said} in ${home!.name} now looks like this`, 'Undo', () => {
      saveProject({ ...(project(home!.id) ?? home!), kinds: was });
      change((x) => {
        setKindLook(x, kind, patternOf(board, kind)?.look);
        if (b.look) must(x, id).look = b.look;
        settle(x);
      });
    });
  };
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
  const shownOn = patternOf(patterns(board), kind)?.look;
  return (
    <>
      <h3>Look</h3>
      <Segmented label="Look" options={LOOKS} value={look} onPick={pick} />
      {look !== 'label' && (
        <div className="row picture">
          {picture && <img src={picture} alt="" />}
          <Button disabled={busy} onClick={() => file.current!.click()}>
            {busy ? 'Reading…' : picture ? 'Change picture…' : 'Add picture…'}
          </Button>
          {b.picture && <Button onClick={() => alter((it) => delete it.picture)}>Remove picture</Button>}
          <input id="f-picture" ref={file} type="file" accept="image/*" hidden onChange={add} />
        </div>
      )}
      {kind && b.look && (
        <div className="said pattern">
          <span>Only this block looks like this.</span>
          <Button onClick={onBoard}>Every {said} here</Button>
          {home && (
            <Button onClick={inProject}>
              Every {said} in {home.name}
            </Button>
          )}
        </div>
      )}
      {kind && !b.look && home && shownOn && patternOf(home, kind)?.look !== shownOn && (
        <div className="said pattern">
          <span>Every {said} on this board looks like this.</span>
          <Button onClick={inProject}>Also in all of {home.name}</Button>
        </div>
      )}
    </>
  );
}
