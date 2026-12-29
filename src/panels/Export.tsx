import { get, put } from '../core/storage';
import { useRef, useState } from 'react';
import { part } from '../core/part';
import { toBlocksCSV, toLinksCSV } from '../core/csv';
import { toJSON } from '../core/json';
import { toMarkdown } from '../core/markdown';
import { toMermaid } from '../core/mermaid';
import { toPNG } from '../core/png';
import { withPatterns } from '../core/projects';
import { partOf, topsOf } from '../core/several';
import { scene } from '../map/scene';
import { isEmpty, themeOf } from '../core/theme';
import { tinted } from '../core/tint';
import type { Part } from '../core/types';
import { copyText, download } from '../state/files';
import { openPanel, plural } from '../state/messages';
import { useBoard, useDoing, useUi } from '../state/ui';
import { Button, Check, Code, Row, Segmented } from '../ui/controls';
import { Sheet } from './Sheet';

type Format = 'ai' | 'json' | 'csv' | 'mermaid';
const FORMATS: [Format, string][] = [
  ['ai', 'For AI'],
  ['json', 'JSON'],
  ['csv', 'Tables'],
  ['mermaid', 'Mermaid'],
];
const ABOUT: Record<Format, string> = {
  ai: 'Readable text. You can edit it and import it back.',
  json: 'For other apps. You can import it back.',
  csv: 'For spreadsheets.',
  mermaid: 'For Mermaid diagram tools.',
};
interface Options {
  format: Format;
  aiLayout: boolean;
  jsonLayout: boolean;
  hidden: boolean;
  aiTheme: boolean;
  jsonTheme: boolean;
  table: 'blocks' | 'links';
}
const KEY = 'blockplan.export',
  START: Options = {
    format: 'ai',
    aiLayout: false,
    jsonLayout: true,
    hidden: true,
    aiTheme: false,
    jsonTheme: true,
    table: 'blocks',
  };
function saved(): Options {
  try {
    const o: Options = { ...START, ...JSON.parse(get(KEY) ?? '{}') };
    return Object.hasOwn(ABOUT, o.format) ? o : START;
  } catch {
    return START;
  }
}
function write(b: Part, o: Options): [ext: string, text: string] {
  switch (o.format) {
    case 'ai':
      return ['md', toMarkdown(b, { layout: o.aiLayout, hidden: o.hidden, theme: o.aiTheme })];
    case 'json':
      return ['json', toJSON(b, { layout: o.jsonLayout, hidden: o.hidden, theme: o.jsonTheme })];
    case 'mermaid':
      return ['txt', toMermaid(b)];
    case 'csv':
      return o.table === 'links' ? ['links.csv', toLinksCSV(b)] : ['blocks.csv', toBlocksCSV(b, { hidden: o.hidden })];
  }
}
const SEVERAL = '*';
let lastScope: string | null = null; // the whole board, or the id of one block

export function Export() {
  const whole = withPatterns(useBoard()),
    { root, sel, tint } = useUi(),
    several = useDoing('pick')?.ids,
    [o, setOptions] = useState(saved),
    chosen = several?.size ? topsOf(whole, several) : [],
    [picked, setScope] = useState(chosen.length ? SEVERAL : lastScope),
    box = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<Options>) => {
    const next = { ...o, ...patch };
    setOptions(next);
    put(KEY, JSON.stringify(next));
  };
  const parts: [string | null, string][] = [[null, 'Whole board']];
  if (chosen.length) parts.push([SEVERAL, `${several!.size} selected`]);
  if (root) parts.push([root, 'This subgraph']);
  if (sel && sel !== root) parts.push([sel, 'Selected block']);
  const scope = parts.some(([k]) => k === picked) ? picked : null,
    some = scope === SEVERAL ? partOf(whole, scene(), root, chosen) : null,
    board = some ?? part(whole, scope),
    [ext, text] = write(board, o),
    csv = o.format === 'csv',
    key = o.format === 'ai' ? 'aiLayout' : 'jsonLayout',
    look = o.format === 'ai' ? 'aiTheme' : 'jsonTheme';
  return (
    <Sheet title="Export">
      <Segmented label="Format" options={FORMATS} value={o.format} onPick={(format) => set({ format })} />
      <p>{ABOUT[o.format]}</p>
      {parts.length > 1 && (
        <Segmented
          label="What to export"
          options={parts}
          value={scope}
          onPick={(k) => {
            if (k !== SEVERAL) lastScope = k;
            setScope(k);
          }}
        />
      )}
      {!!board.outside?.length && (
        <p>
          {plural(board.outside.length, 'link')} to the rest of the board{' '}
          {o.format === 'mermaid' ? 'not included' : 'listed for context'}.
        </p>
      )}
      {csv && (
        <Segmented
          label="Table"
          options={
            [
              ['blocks', 'Blocks'],
              ['links', 'Links'],
            ] as const
          }
          value={o.table}
          onPick={(table) => set({ table })}
        />
      )}
      {(o.format === 'ai' || o.format === 'json') && (
        <Check id="f-layout" checked={o[key]} onPick={(on) => set({ [key]: on })}>
          Include layout
        </Check>
      )}
      {(o.format === 'ai' || o.format === 'json') && !isEmpty(themeOf(board)) && (
        <Check id="f-with-theme" checked={o[look]} onPick={(on) => set({ [look]: on })}>
          Include theme
        </Check>
      )}
      {o.format !== 'mermaid' && !(csv && o.table === 'links') && board.blocks.some((b) => b.detail) && (
        <Check id="f-hidden" checked={o.hidden} onPick={(hidden) => set({ hidden })}>
          Include hidden notes
        </Check>
      )}
      {(o.format === 'ai' || o.format === 'json') && board.blocks.some((b) => b.picture) && (
        <p>Pictures are left out. Use a backup to keep them.</p>
      )}
      <Code id="f-out" ref={box} value={text} aria-label="Exported text" />
      <Row>
        <Button look="fill" onClick={() => copyText(text, box.current)}>
          Copy
        </Button>
        <Button onClick={() => download(ext, csv ? '\ufeff' + text : text)}>
          {csv ? 'Save table' : `Save .${ext}`}
        </Button>
        {whole.blocks.length + whole.links.length > 0 && (
          <Button onClick={() => download('png', some ? toPNG(tinted(some, tint)) : toPNG(tinted(whole, tint), root))}>
            Save picture
          </Button>
        )}
        {whole.blocks.length > 0 && <Button onClick={() => openPanel({ name: 'present' })}>Present…</Button>}
        <Button onClick={() => openPanel({ name: 'import' })}>Import…</Button>
      </Row>
    </Sheet>
  );
}
