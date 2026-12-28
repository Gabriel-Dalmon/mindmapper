import type { CSSProperties } from 'react';
import { setLookTo } from '../state/actions';
import { useUi } from '../state/ui';
import type { Mode, Theme } from '../themes/theme';
import { variables } from '../themes/apply';
import { THEMES, type ThemeId } from '../themes/themes';
import { Button, Segmented } from '../ui/controls';

const MODES: [Mode, string][] = [
  ['auto', 'Like device'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];
/** Each theme shows itself: its own background, bar, main colour and corners. */
export function ThemePicker() {
  const { theme, mode } = useUi();
  return (
    <>
      <h3>Look of the app</h3>
      <div className="themes" role="group" aria-label="Theme">
        {(Object.entries(THEMES) as [ThemeId, Theme][]).map(([id, t]) => (
          <Button
            key={id}
            className="theme"
            aria-pressed={id === theme}
            style={variables(t) as CSSProperties}
            onClick={() => setLookTo({ theme: id })}
          >
            <span className="sample" aria-hidden="true">
              <i style={{ background: t.blocks.yellow }} />
              <i style={{ background: t.blocks.coral }} />
              <i style={{ background: t.blocks.blue }} />
            </span>
            {t.label}
          </Button>
        ))}
      </div>
      <Segmented label="Light or dark" options={MODES} value={mode} onPick={(mode) => setLookTo({ mode })} />
    </>
  );
}
