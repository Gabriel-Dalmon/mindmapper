import type { ReactNode } from 'react';
import { closePanel } from '../state/actions';
import { Button } from '../ui/controls';

/** What every panel looks like: a title that stays in sight, a way out, and the content. */
export const Sheet = ({ title, children }: { title: string; children: ReactNode }) => (
  <>
    <div className="top">
      <h2>{title}</h2>
      <Button look="act" onClick={closePanel}>
        Done
      </Button>
    </div>
    {children}
  </>
);
