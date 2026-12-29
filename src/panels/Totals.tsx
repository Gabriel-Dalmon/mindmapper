import { must } from '../core/tree';
import { reflow } from '../core/spacing';
import { change } from '../core/store';
import { isSum, SUM, totalsIn } from '../core/totals';
import type { Block } from '../core/types';
import { useBoard } from '../state/ui';
import { Button } from '../ui/controls';

/** What the numbers of the blocks inside add up to, each to show on the card of the block around them. */
export function Totals({ b }: { b: Block }) {
  const board = useBoard(),
    all = totalsIn(board, b.id);
  if (!all.length) return null;
  const own = (name: string) => b.fields.find((f) => f.name.toLowerCase() === name.toLowerCase());
  const show = (name: string) =>
    change((x) => {
      const it = must(x, b.id),
        f = it.fields.find((k) => k.name.toLowerCase() === name.toLowerCase());
      if (f) f.value = SUM;
      else it.fields.push({ name, value: SUM });
      reflow(x, b.id);
    });
  return (
    <ul aria-label="Totals of what is inside">
      {all.map((t) => {
        const mine = own(t.name);
        return (
          <li key={t.name} className="total">
            <span>
              Total {t.name}: <b>{t.value}</b>
            </span>
            {mine && isSum(mine.value) ? (
              <small>on the card</small>
            ) : (
              !mine?.value && (
                <Button look="act" aria-label={`Show total ${t.name} on the card`} onClick={() => show(t.name)}>
                  Show on card
                </Button>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}
