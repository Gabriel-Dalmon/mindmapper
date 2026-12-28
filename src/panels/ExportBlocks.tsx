import { useRef, useState } from 'react';
import { allRows, listColumns, listCSV, listMarkdown } from '../core/blocklist';
import { project } from '../core/projects';
import { copyText, download, plural } from '../state/actions';
import { Button, Code, Row, Segmented } from '../ui/controls';
import { useList } from '../views/list';
import { useBoards } from './Search';
import { Sheet } from './Sheet';

const FORMATS = [
  ['csv', 'Spreadsheet'],
  ['md', 'For AI'],
] as const;
/** The rows of a project's list as they are shown, on every page of it. */
export function ExportBlocks({ id }: { id: string }) {
  const boards = useBoards(),
    order = useList((s) => s.order),
    kind = useList((s) => s.kind),
    [format, setFormat] = useState<(typeof FORMATS)[number][0]>('csv'),
    box = useRef<HTMLTextAreaElement>(null),
    p = project(id);
  if (!p) return null;
  const by = new Map(allRows(p, boards).map((r) => [r.key, r])),
    rows = order.map((k) => by.get(k)).filter((r) => r !== undefined),
    cols = listColumns(p, rows, kind),
    name = p.name + (kind ? ` - ${kind}` : ''),
    text = format === 'csv' ? listCSV(rows, cols) : listMarkdown(name, rows, cols);
  return (
    <Sheet title="Export list">
      <Segmented label="Format" options={FORMATS} value={format} onPick={setFormat} />
      <p>
        {plural(rows.length, 'block')}, filtered and sorted as in the list, with notes but not hidden notes. This is for
        reading elsewhere; to bring edits back in, export the project instead.
      </p>
      <Code id="f-out" ref={box} value={text} aria-label="Exported text" />
      <Row>
        <Button look="fill" onClick={() => copyText(text, box.current)}>
          Copy
        </Button>
        <Button onClick={() => download(format, format === 'csv' ? '\ufeff' + text : text, name)}>
          {format === 'csv' ? 'Save table' : 'Save .md'}
        </Button>
      </Row>
    </Sheet>
  );
}
