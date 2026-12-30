import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorNote } from './ui';

interface Props { children: ReactNode; label: string }
interface State { error: Error | null }

/** Contains a failure to one panel so the map and other modules keep working. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.label}]`, error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-4">
          <ErrorNote error={`${this.props.label} failed to render: ${this.state.error.message}`} retry={() => this.setState({ error: null })} />
        </div>
      );
    }
    return this.props.children;
  }
}
