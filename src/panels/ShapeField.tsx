import type { Block } from '@mindmapper/format';
import { freeArea, setOutline, startAdjust, startDraw } from '../state/shape';
import { Button, Row } from '../ui/controls';

/** How a block is outlined on the map. */
export const ShapeField = ({ b }: { b: Block }) => (
  <>
    <h3>Shape</h3>
    <Row>
      {b.shape ? (
        <>
          <Button onClick={() => startAdjust(b.id)}>Edit shape…</Button>
          <Button onClick={() => startDraw(b.id)}>Redraw…</Button>
          <Button onClick={() => setOutline(b.id, 'card')}>Remove shape</Button>
        </>
      ) : (
        <>
          <Button onClick={() => startDraw(b.id)}>Draw…</Button>
          <Button onClick={() => setOutline(b.id, 'oval')}>Oval</Button>
        </>
      )}
      {b.area && <Button onClick={() => freeArea(b.id)}>Fit to contents</Button>}
    </Row>
  </>
);
