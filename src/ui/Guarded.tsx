import { Component, type ReactNode } from 'react';
import { note } from '../core/guard';
import { Button } from './controls';

/** Keeps a fault in one part of the screen from taking the rest down with it. */
export class Guarded extends Component<
  { part: string; onClose?: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override componentDidCatch(e: unknown) {
    note(`ERROR in ${this.props.part}: ${e instanceof Error ? e.message : String(e)}`);
  }
  close = () => {
    this.setState({ failed: false });
    this.props.onClose?.();
  };
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="failed" role="alert">
        <p>This part stopped working. Your board is saved.</p>
        <Button look="fill" onClick={this.close}>
          {this.props.onClose ? 'Close' : 'Try again'}
        </Button>
      </div>
    );
  }
}
