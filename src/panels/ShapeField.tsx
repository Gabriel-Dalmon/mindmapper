import type { Block } from '../core/types';
import { freeArea, setOutline, startAdjust, startDraw } from '../state/shape';
import { Button, Row } from '../ui/controls';

/** How a block is outlined on the map. */
export const ShapeField = ({ b }: { b: Block }) => (
  <>
    <h3>Shape</h3>
    <Row>
      {b.shape ? (
        <>
          <Button onClick={() => startAdjust(b.id)}>Adjust shape…</Button>
          <Button onClick={() => startDraw(b.id)}>Draw again…</Button>
          <Button onClick={() => setOutline(b.id, 'card')}>Back to a card</Button>
        </>
      ) : (
        <>
          <Button onClick={() => startDraw(b.id)}>Draw a shape…</Button>
          <Button onClick={() => setOutline(b.id, 'oval')}>Oval</Button>
        </>
      )}
      {b.area && <Button onClick={() => freeArea(b.id)}>Fit outline to its subgraph</Button>}
    </Row>
  </>
);
