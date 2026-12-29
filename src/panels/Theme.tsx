// The theme of a board or a project: how each kind of block and each label of a link looks, on one page.
import { useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import { fieldName } from '../core/words';
import { dropPattern, patternOf, styleKind, styleLink, styleOf, styles } from '../core/kinds';
import { hexOf } from '../core/palette';
import { dashOf, USUAL, WIDTHS } from '../core/links';
import { kindKey, LOOKS } from '../core/looks';
import { project, projects } from '../core/projects';
import {
  addTheme,
  cleanTheme,
  countKind,
  countLabel,
  freeKind,
  freeLabel,
  isEmpty,
  readTheme,
  rulesOf,
  themeOf,
  themeText,
  type NamedTheme,
} from '../core/theme';
import { change, edit, keepStep, S } from '../core/store';
import type { Board, LinkStyle, Theme } from '../core/types';
import { copyText, download } from '../state/files';
import { openPanel, plural, toast } from '../state/messages';
import { useProject } from '../state/projects';
import { boardsOf, editTheme, takeBack } from '../state/theme';
import { useBoard, useUi } from '../state/ui';
import { Button, Check, Field, ListRow, Row, Segmented, Slider, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { BorderField } from './BorderField';
import { LINE } from './LinkStyle';
import { useBoards } from '../state/stored';
import { Sheet } from './Sheet';
import { Swatches } from './Swatches';

/** Every name once, whatever its capitals, in the order they came. */
function names(...lists: string[][]) {
  const seen = new Map<string, string>();
  for (const n of lists.flat()) if (kindKey(n) && !seen.has(kindKey(n))) seen.set(kindKey(n), n.trim());
  return [...seen.values()];
}
const LineSample = ({ style }: { style: Partial<LinkStyle> }) => {
  const w = Math.min(10, style.width ?? USUAL);
  return (
    <svg className="sampled" viewBox="0 0 44 24" aria-hidden="true">
      <path
        d="M6 12H38"
        style={{ stroke: style.color && style.color !== 'plain' ? hexOf(style.color) : 'var(--ink)', strokeWidth: w }}
        strokeDasharray={dashOf(style.line, w)}
      />
    </svg>
  );
};

/** `id`: a project, or null for the open board. */
export function ThemePanel({ id }: { id: string | null }) {
  const board = useBoard(),
    home = useProject(),
    all = useBoards(),
    atlas = useUi((s) => s.atlas),
    [open, setOpen] = useState(''),
    [more, setMore] = useState<{ kinds: string[]; labels: string[] }>({ kinds: [], labels: [] }),
    p = project(id);
  if (id && !p) return null;
  const own: Theme = p ?? board, // what this page changes
    under = p ? null : home, // what holds where that says nothing
    boards = boardsOf(id, all),
    rules = rulesOf(p ? { kinds: p.kinds, linkStyles: p.linkStyles } : board),
    below = rulesOf(under ? { kinds: under.kinds, linkStyles: under.linkStyles } : {}),
    name = p?.name ?? board.name;
  const kinds = names(
      (own.kinds ?? []).map((k) => k.name),
      boards.flatMap((b) => b.blocks.map((x) => x.kind)),
      (under?.kinds ?? []).map((k) => k.name),
      more.kinds,
    ),
    labels = names(
      (own.linkStyles ?? []).map((s) => s.name),
      boards.flatMap((b) => b.links.map((l) => l.label)),
      (under?.linkStyles ?? []).map((s) => s.name),
      more.labels,
    );
  /** Lets go of what single blocks or links say themselves, on every board this theme holds for. */
  const free = (fn: (b: Board) => void) => {
    const was = boards.map((b) => [b.id, structuredClone(b)] as const);
    for (const b of boards) edit(b.id, fn);
    editTheme(id, () => {}, { moves: true });
    toast('Reset to the theme', 'Undo', () => {
      for (const [at, b] of was) edit(at, (x) => void Object.assign(x, b));
      editTheme(id, () => {});
    });
  };
  const row = (key: string, title: string, sub: string, sample: ReactNode, body: () => ReactNode) => (
    <li key={key} className={open === key ? 'styles open' : 'styles'}>
      <Button className="go" aria-expanded={open === key} onClick={() => setOpen(open === key ? '' : key)}>
        {sample}
        <span>
          {title}
          <small>{sub}</small>
        </span>
      </Button>
      {open === key && <div className="styling">{body()}</div>}
    </li>
  );
  const about = (n: number, word: string, mine: boolean, theirs: boolean) =>
    (n ? plural(n, word) : 'Not used yet') + (theirs && !mine ? `, from ${under!.name}` : ''); // only a board has something under it

  const kindRow = (kind: string) => {
    const mine = patternOf(own, kind),
      theirs = under ? patternOf(under, kind) : undefined,
      color = rules.color(kind),
      look = rules.look(kind) ?? 'card',
      usual = below.look(kind) ?? 'card',
      n = countKind(boards, kind),
      border = rules.border(kind),
      starts = theirs?.fields.length ? theirs.fields : (mine?.fields ?? []);
    return row(
      'k ' + kindKey(kind),
      kind,
      about(n.all, 'block', !!mine && styles(mine), !!theirs && styles(theirs)),
      <i
        className={'sampled ' + look + (color ? '' : ' unset')}
        style={
          {
            '--c': hexOf(color ?? 'plain'),
            ...(border?.width && {
              outline: `${Math.min(4, border.width)}px ${border.line ?? 'solid'} ${border.color ? hexOf(border.color) : 'var(--ink)'}`,
            }),
          } as CSSProperties
        }
      />,
      () => (
        <>
          <Swatches
            id={'theme' + id + kindKey(kind)}
            value={color ?? ''}
            onPick={(c, key) => editTheme(id, (t) => styleKind(t, kind, { color: c }), { key })}
            none={{
              label: below.color(kind) ? `Colour from ${under!.name}` : 'No shared colour',
              onPick: () => editTheme(id, (t) => styleKind(t, kind, { color: undefined })),
            }}
          />
          <Segmented
            label="Look"
            options={LOOKS}
            value={look}
            onPick={(k) =>
              editTheme(id, (t) => styleKind(t, kind, { look: k === usual ? undefined : k }), { moves: true })
            }
          />
          <BorderField
            id={'theme' + id + kindKey(kind)}
            value={mine?.border}
            usual={below.border(kind)}
            onPick={(border, key) => {
              if (!id) keepStep(key);
              editTheme(id, (t) => styleKind(t, kind, { border }), { key });
            }}
          />
          <Check
            checked={!!rules.tag(kind)}
            onPick={(on) =>
              editTheme(id, (t) => styleKind(t, kind, { tag: on === !!below.tag(kind) ? undefined : on }), {
                moves: true,
              })
            }
          >
            Show “{kind}” on cards
          </Check>
          {theirs?.fields.length ? (
            <p>
              Fields from {under!.name}: {theirs.fields.join(', ')}
            </p>
          ) : (
            <Fields
              key={starts.join()}
              value={starts}
              onDone={(fields) => editTheme(id, (t) => styleKind(t, kind, { fields }))}
            />
          )}
          <Tail
            own={n.own}
            onRename={() => openPanel({ name: 'rename', what: 'kind', from: kind, id, back: { name: 'theme', id } })}
            onFree={() => free((b) => freeKind(b, kind))}
            onDrop={
              mine &&
              (() =>
                editTheme(id, (t) => dropPattern(t, kind), { moves: true, said: `“${kind}” removed from the theme` }))
            }
          />
        </>
      ),
    );
  };
  const linkRow = (label: string) => {
    const mine = styleOf(own, label),
      theirs = under ? styleOf(under, label) : undefined,
      style = rules.link(label),
      base = below.link(label),
      n = countLabel(boards, label);
    const set = (patch: Partial<LinkStyle>, key?: string) => editTheme(id, (t) => styleLink(t, label, patch), { key });
    return row(
      'l ' + kindKey(label),
      label,
      about(n.all, 'link', !!mine, !!theirs),
      <LineSample style={style} />,
      () => (
        <>
          <Swatches
            id={'theme-' + id + kindKey(label)}
            value={style.color ?? 'plain'}
            plain="var(--ink)"
            onPick={(c, key) => set({ color: c === (base.color ?? 'plain') ? undefined : c }, key)}
          />
          <Slider
            label="Thickness"
            steps={WIDTHS}
            value={style.width ?? USUAL}
            onPick={(w) => {
              const key = 'width' + kindKey(label);
              if (!id) keepStep(key);
              set({ width: w === (base.width ?? USUAL) ? undefined : w }, key);
            }}
          />
          <Segmented
            label="Line"
            options={LINE}
            value={style.line ?? 'solid'}
            onPick={(k) => set({ line: k === (base.line ?? 'solid') ? undefined : k })}
          />
          <Tail
            own={n.own}
            onRename={() => openPanel({ name: 'rename', what: 'label', from: label, id, back: { name: 'theme', id } })}
            onFree={() => free((b) => freeLabel(b, label))}
            onDrop={
              mine &&
              (() =>
                editTheme(id, (t) => styleLink(t, label, { color: undefined, width: undefined, line: undefined }), {
                  said: `“${label}” removed from the theme`,
                }))
            }
          />
        </>
      ),
    );
  };
  const text = themeText(name, themeOf(own));
  return (
    <Sheet title="Theme">
      {home && !atlas ? (
        <Segmented
          label="Whose theme"
          options={[
            ['', 'This board'],
            [home.id, home.name],
          ]}
          value={id ?? ''}
          onPick={(k) => openPanel({ name: 'theme', id: k || null })}
        />
      ) : null}
      {(p || under) && (
        <p>{p ? `For every board in ${p.name}. A board can override it.` : `Overrides the theme of ${under!.name}.`}</p>
      )}
      <h3>Blocks</h3>
      <ul>{kinds.map(kindRow)}</ul>
      <Add
        id="f-new-kind"
        label="New kind"
        placeholder="person, place, task…"
        onAdd={(t) => {
          setMore({ ...more, kinds: [...more.kinds, t] });
          setOpen('k ' + kindKey(t));
        }}
      />
      <h3>Links</h3>
      <ul>{labels.map(linkRow)}</ul>
      <Add
        id="f-new-label"
        label="New link label"
        placeholder="road, river, married…"
        onAdd={(t) => {
          setMore({ ...more, labels: [...more.labels, t] });
          setOpen('l ' + kindKey(t));
        }}
      />
      <h3>Reuse</h3>
      <Row>
        {under && !isEmpty(themeOf(own)) && <ToProject board={board} />}
        {!isEmpty(themeOf(own)) && (
          <>
            <Button onClick={() => copyText(text)}>Copy</Button>
            <Button onClick={() => download('theme.json', text, name)}>Save file</Button>
          </>
        )}
        <Button onClick={() => openPanel({ name: 'useTheme', id })}>Import…</Button>
      </Row>
    </Sheet>
  );
}
/** Under an open kind or label: what goes its own way, and the way out of the theme. */
const Tail = (p: { own: number; onRename: () => void; onFree: () => void; onDrop?: () => void }) => (
  <div className="styled">
    {p.own > 0 && (
      <>
        <span>{p.own} styled separately</span>
        <Button onClick={p.onFree}>
          <Icon name="reset" />
          Reset
        </Button>
      </>
    )}
    <Button onClick={p.onRename}>
      <Icon name="edit" />
      Rename…
    </Button>
    {p.onDrop && (
      <Button look="bad" onClick={p.onDrop}>
        <Icon name="bin" />
        Remove
      </Button>
    )}
  </div>
);
/** Gives what a board says about looks to its whole project. */
function ToProject({ board }: { board: Board }) {
  const home = useProject();
  if (!home) return null;
  const give = () => {
    const before = structuredClone(board);
    editTheme(home.id, (t) => addTheme(t, themeOf(board)), { moves: true });
    change((b) => {
      delete b.kinds;
      delete b.linkStyles;
    });
    toast(`Applied to all of ${home.name}`, 'Undo', () => {
      takeBack(home);
      change((b) => void Object.assign(b, before));
    });
  };
  return <Button onClick={give}>Apply to all of {home.name}</Button>;
}
function Fields({ value, onDone }: { value: string[]; onDone: (names: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  const done = () => {
    const next = names(text.split(',').map(fieldName));
    if (next.join('\n') !== value.join('\n')) onDone(next);
  };
  return (
    <Field label="Fields for new blocks">
      <TextInput
        className="starts"
        value={text}
        placeholder="born, died, role…"
        onText={setText}
        onBlur={done}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </Field>
  );
}
function Add(p: { id: string; label: string; placeholder: string; onAdd: (name: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!kindKey(text)) return;
    p.onAdd(text.replace(/[()]/g, '').trim());
    setText('');
  };
  return (
    <div className="line">
      <TextInput
        id={p.id}
        aria-label={p.label}
        value={text}
        placeholder={text ? '' : `${p.label}: ${p.placeholder}`}
        onText={setText}
        onKeyDown={(e) => e.key === 'Enter' && add()}
      />
      <Button typing onClick={add}>
        Add
      </Button>
    </div>
  );
}

const about = (t: Theme) =>
  [t.kinds?.length && plural(t.kinds.length, 'kind'), t.linkStyles?.length && plural(t.linkStyles.length, 'link label')]
    .filter(Boolean)
    .join(', ');
/** Taking over a theme from another board or project, a file or some text. */
export function UseTheme({ id, got }: { id: string | null; got?: NamedTheme }) {
  const board = useBoard(),
    home = useProject(),
    all = useBoards(),
    [text, setText] = useState(''),
    file = useRef<HTMLInputElement>(null),
    p = project(id);
  const take = (t: Theme, from: string) => {
    editTheme(id, (mine) => addTheme(mine, structuredClone(cleanTheme(t))), {
      moves: true,
      said: from ? `Theme of ${from} added` : 'Theme added',
    });
    openThemeOf(id);
  };
  const read = (s: string) => {
    const t = readTheme(s);
    if (!t || isEmpty(t)) toast('That is not a theme. Copy one from a Theme page and paste it here.');
    else take(t, t.name);
  };
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) read(await f.text());
  };
  const others = [
    ...projects().filter((x) => x.id !== id),
    ...all.filter((b) => (id ? true : b.id !== board.id)).map((b) => (b.id === S.board.id ? board : b)),
  ].filter((t) => !isEmpty(themeOf(t)));
  if (got)
    return (
      <Sheet title="Apply theme">
        <p>
          {got.name ? `“${got.name}”` : 'This theme'} styles {about(got)}. Everything else stays as it is.
        </p>
        <Row>
          <Button look="fill" onClick={() => take(got, got.name)}>
            Apply to {p?.name ?? board.name}
          </Button>
          {!id && home && (
            <Button onClick={() => openPanel({ name: 'useTheme', id: home.id, got })}>
              Apply to all of {home.name}…
            </Button>
          )}
        </Row>
      </Sheet>
    );
  return (
    <Sheet title="Import theme">
      <p>Adds to the theme of {p?.name ?? board.name}. Where both style the same thing, the import wins.</p>
      <ul>
        {others.map((t) => (
          <ListRow key={t.id} title={t.name} sub={about(themeOf(t))} onPick={() => take(themeOf(t), t.name)} />
        ))}
      </ul>
      <Field label={others.length ? 'Or paste a theme' : 'Paste a theme'}>
        <textarea
          id="f-theme"
          className="code"
          value={text}
          placeholder="A theme you copied"
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      <Row>
        <Button look="fill" disabled={!text.trim()} onClick={() => read(text)}>
          Import
        </Button>
        <Button onClick={() => file.current!.click()}>Open file…</Button>
        <Button onClick={() => openThemeOf(id)}>Back</Button>
      </Row>
      <input id="f-theme-file" ref={file} type="file" accept=".json,.txt" hidden onChange={pick} />
    </Sheet>
  );
}
const openThemeOf = (id: string | null) => openPanel({ name: 'theme', id });
