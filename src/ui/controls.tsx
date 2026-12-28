// The controls every panel is built from. Their look lives in styles/controls.css and follows the theme.
import type { ComponentProps, ReactNode } from 'react';
import { keepFocus } from '../dom';

type Look = 'plain' | 'fill' | 'act' | 'bad';
interface ButtonProps extends Omit<ComponentProps<'button'>, 'type'> {
  /** fill: the main action. act: a quiet one inside a list. bad: deletes something. */
  look?: Look;
  /** Leaves the keyboard open when pressed. */
  typing?: boolean;
}
export const Button = ({ look = 'plain', typing, className = '', ...rest }: ButtonProps) => (
  <button
    type="button"
    className={[look === 'plain' ? '' : look, className].filter(Boolean).join(' ') || undefined}
    {...(typing ? keepFocus : {})}
    {...rest}
  />
);

/** A label with the control it names. */
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label>
    {label}
    {children}
  </label>
);
type InputProps = Omit<ComponentProps<'input'>, 'onChange'> & { onText: (text: string) => void };
export const TextInput = ({ onText, ...rest }: InputProps) => (
  <input autoComplete="off" onChange={(e) => onText(e.target.value)} {...rest} />
);
type AreaProps = Omit<ComponentProps<'textarea'>, 'onChange'> & { onText: (text: string) => void };
export const TextArea = ({ onText, ...rest }: AreaProps) => (
  <textarea onChange={(e) => onText(e.target.value)} {...rest} />
);
export const Check = ({
  children,
  onPick,
  ...rest
}: Omit<ComponentProps<'input'>, 'type' | 'onChange'> & { onPick: (on: boolean) => void }) => (
  <label className="check">
    <input type="checkbox" onChange={(e) => onPick(e.target.checked)} {...rest} />
    <span>{children}</span>
  </label>
);

type Option<K> = readonly [value: K, text: string];
/** One choice out of a few, all in sight. */
export function Segmented<K extends string | null>(p: {
  label?: string;
  labelledBy?: string;
  options: readonly Option<K>[];
  value: K;
  onPick: (value: K) => void;
  typing?: boolean;
}) {
  return (
    <div className="seg" role="group" aria-label={p.label} aria-labelledby={p.labelledBy}>
      {p.options.map(([k, text]) => (
        <Button key={k ?? ''} typing={p.typing} aria-pressed={k === p.value} onClick={() => p.onPick(k)}>
          {text}
        </Button>
      ))}
    </div>
  );
}
/** A number from a few steps, thin to thick. */
export function Slider(p: { label: string; steps: readonly number[]; value: number; onPick: (value: number) => void }) {
  const off = p.steps.map((s) => Math.abs(s - p.value)),
    at = off.indexOf(Math.min(...off)),
    said = p.value ? String(p.value) : 'None';
  return (
    <label className="slider">
      <span>{p.label}</span>
      <input
        type="range"
        min={0}
        max={p.steps.length - 1}
        step={1}
        value={at}
        aria-label={p.label}
        aria-valuetext={said}
        onChange={(e) => p.onPick(p.steps[+e.target.value])}
      />
      <output>{said}</output>
    </label>
  );
}
/** Suggestions in one line that scrolls sideways. */
export const Chips = (p: {
  label?: string;
  items: string[];
  value?: string;
  onPick: (t: string) => void;
  typing?: boolean;
}) =>
  p.items.length ? (
    <div className="row chips" role={p.label && 'group'} aria-label={p.label}>
      {p.items.map((t) => (
        <Button
          key={t}
          typing={p.typing}
          aria-pressed={p.value === undefined ? undefined : t === p.value}
          onClick={() => p.onPick(t)}
        >
          {t}
        </Button>
      ))}
    </div>
  ) : null;
export const Row = ({ children }: { children: ReactNode }) => <div className="row">{children}</div>;
/** A line in a list: pressing it goes somewhere, `children` are further actions. */
export const ListRow = (p: {
  title: string;
  sub?: string;
  current?: boolean;
  /** Leads nowhere. */
  off?: boolean;
  onPick: () => void;
  children?: ReactNode;
}) => (
  <li className={p.current ? 'cur' : undefined}>
    <Button className="go" disabled={p.off} onClick={p.onPick}>
      {p.title}
      {p.sub && <small>{p.sub}</small>}
    </Button>
    {p.children}
  </li>
);
/** Text to copy out of the app. */
export const Code = (props: ComponentProps<'textarea'>) => <textarea className="code" readOnly {...props} />;
