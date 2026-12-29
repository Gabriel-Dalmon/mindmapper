import { put } from '../core/storage';
import { useEffect } from 'react';
import { find, nameOf } from '../core/tree';
import { bendsFrom, isLoose, STYLE_KEYS, turned, USUAL, WIDTHS } from '../core/links';
import { change, keepStep } from '../core/store';
import { uses } from '../core/rename';
import { styleLink } from '../core/kinds';
import { hasOwn, linkLook, rulesOf } from '../core/theme';
import type { Link, LinkStyle, Project } from '../core/types';
import { ARROWS, linkOf } from '../state/edits';
import { closePanel, undoToast } from '../state/messages';
import { jump } from '../state/moving';
import { duplicateArrow, edgeOf, revealLink, setVia } from '../state/links';
import { startLine } from '../state/shape';
import { spread } from '../state/theme';
import { useBoard, useUi } from '../state/ui';
import { Button, Field, ListRow, Row, Segmented, Slider, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { LinkNames } from './LinkNames';
import { LINE } from './LinkStyle';
import { LookHead } from './LookHead';
import { RenameButton } from './Rename';
import { Sheet } from './Sheet';
import { Styled } from './Styled';
import { Swatches } from './Swatches';

export function EditLink({ id, focus }: { id: string; focus?: boolean }) {
  const board = useBoard(),
    l = board.links.find((x) => x.id === id);
  useEffect(() => queueMicrotask(() => revealLink(id)), [id]); // once the panel has its size
  useUi((s) => s.looks); // the project's theme may change
  if (!l) return null;
  const rules = rulesOf(board),
    theme = rules.link(l.label),
    label = l.label.trim(),
    now = linkLook(rules, l);
  /** What is undefined goes, back to how links usually are. */
  const set = (patch: Partial<Link>, key = Object.keys(patch).join() + id) =>
    change((b) => {
      const x = linkOf(b, id);
      Object.assign(x, patch);
      for (const k of Object.keys(patch) as (keyof Link)[]) if (x[k] === undefined) delete x[k];
    }, key);
  /** One thing about how it looks; left to the theme when that says the same. */
  const style = (patch: Partial<LinkStyle>, key?: string) => {
    const usual = { color: theme.color ?? 'plain', width: theme.width ?? USUAL, line: theme.line ?? 'solid' };
    for (const k of STYLE_KEYS) if (k in patch && patch[k] === usual[k]) patch[k] = undefined;
    set(patch, key);
  };
  const follow = (x: Link) => STYLE_KEYS.forEach((k) => delete x[k]);
  const all = (to: Project | null) =>
    spread(
      to,
      (t) =>
        styleLink(t, label, Object.fromEntries(STYLE_KEYS.flatMap((k) => (l[k] === undefined ? [] : [[k, l[k]]])))),
      (b) => {
        follow(linkOf(b, id));
        // or the board would go on saying otherwise
        if (to) styleLink(b, label, Object.fromEntries(STYLE_KEYS.map((k) => [k, undefined])));
      },
      `Applied to every “${label}” in ${to ? to.name : 'this board'}`,
    );
  const swap = () =>
    change((b) => {
      b.links = b.links.map((x) => (x.id === id ? turned(x) : x));
    });
  const bend = () => {
    const e = edgeOf(id);
    if (!e) return;
    // a clear bend to the side of the middle, to pull from there
    const [a, c] = [e.dots[0], e.dots.at(-1)!],
      s = Math.min(60, Math.hypot(c.x - a.x, c.y - a.y) / 4) / (Math.hypot(c.x - a.x, c.y - a.y) || 1),
      at = { x: (a.x + c.x) / 2 - (c.y - a.y) * s, y: (a.y + c.y) / 2 + (c.x - a.x) * s };
    change((b) => setVia(linkOf(b, id), bendsFrom(e.frame, [[at.x, at.y]])));
  };
  const remove = () => {
    change((b) => {
      b.links = b.links.filter((x) => x.id !== id);
    });
    undoToast(isLoose(l) ? 'Arrow deleted' : 'Link deleted');
  };
  const end = (at: string, sub: string) =>
    find(board, at) ? (
      <ListRow title={nameOf(board, at)} sub={sub} onPick={() => jump(at)} />
    ) : (
      <ListRow title="Not connected" sub={sub} off onPick={() => {}} />
    );
  return (
    <Sheet
      title={isLoose(l) ? 'Edit arrow' : 'Edit link'}
      tools={
        isLoose(l) && (
          <Button className="ic" aria-label="Duplicate" onClick={() => duplicateArrow(id)}>
            <Icon name="copy" />
          </Button>
        )
      }
    >
      <div className="ends">
        <ul>
          {end(l.from, 'From')}
          {end(l.to, 'To')}
        </ul>
        <Button onClick={swap}>
          <Icon name="swap" />
          Swap
        </Button>
      </div>
      <Field label="Label">
        <div className="line">
          <TextInput
            id="f-label"
            aria-label="Label"
            value={l.label}
            placeholder="door, married, road…"
            autoFocus={focus}
            onText={(label) => set({ label })}
            onKeyDown={(e) => e.key === 'Enter' && closePanel()}
          />
          {label && uses([board], 'label', label) > 1 && (
            <RenameButton what="label" name={label} id={null} back={{ name: 'link', id }} />
          )}
        </div>
      </Field>
      <LinkNames value={l.label} onPick={(label) => set({ label })} />
      <div className="cap" id="dir-cap">
        Direction
      </div>
      <Segmented
        labelledBy="dir-cap"
        options={ARROWS}
        value={l.dir}
        onPick={(dir) => {
          set({ dir });
          put('blockplan.dir', dir);
        }}
      />
      <LookHead />
      <Swatches id={id} value={now.color ?? 'plain'} plain="var(--ink)" onPick={(c, key) => style({ color: c }, key)} />
      <Slider
        label="Thickness"
        steps={WIDTHS}
        value={now.width ?? USUAL}
        onPick={(width) => {
          keepStep('width' + id); // one drag, one step to undo
          style({ width });
        }}
      />
      <Segmented label="Line" options={LINE} value={now.line ?? 'solid'} onPick={(line) => style({ line })} />
      <Styled name={label} own={hasOwn(l)} onSpread={all} onFollow={() => change((b) => follow(linkOf(b, id)))} />
      <h3>Shape</h3>
      <Row>
        <Button onClick={() => startLine(id)}>Edit shape…</Button>
        {l.via ? (
          <Button onClick={() => set({ via: undefined, angled: undefined })}>Straighten</Button>
        ) : (
          <Button onClick={bend}>Curve</Button>
        )}
      </Row>
      <p>You can also drag the dots on the map. Drag an end to reconnect it.</p>
      <Row>
        <Button look="bad" onClick={remove}>
          {isLoose(l) ? 'Delete arrow' : 'Delete link'}
        </Button>
      </Row>
    </Sheet>
  );
}
