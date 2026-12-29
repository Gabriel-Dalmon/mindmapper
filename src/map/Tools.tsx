import { hideToast, plural } from '../state/messages';
import { useUi } from '../state/ui';
import { Button } from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';

export interface ToolProps {
  icon: IconName;
  text: string;
  onPick: () => void;
  main?: boolean;
  count?: number;
  off?: boolean;
}
export const Tool = ({ icon, text, onPick, main, count, off }: ToolProps) => (
  <Button
    look={main ? 'fill' : 'plain'}
    aria-label={count ? `${text}, ${plural(count, 'idea')} waiting` : undefined}
    disabled={off}
    onClick={onPick}
  >
    <Icon name={icon} />
    {text}
    {!!count && (
      <span className="count" aria-hidden="true">
        {count}
      </span>
    )}
  </Button>
);
export function ToastBar() {
  const toast = useUi((s) => s.toast);
  return (
    <div id="toast" role="status" hidden={!toast}>
      <span>{toast?.text}</span>
      {toast?.label && (
        <Button
          onClick={() => {
            hideToast();
            toast.run?.();
          }}
        >
          {toast.label}
        </Button>
      )}
    </div>
  );
}
