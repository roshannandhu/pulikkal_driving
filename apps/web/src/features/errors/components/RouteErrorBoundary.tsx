import { ApiError } from '@pulikkal/shared';
import { AlertTriangle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EmptyState } from '../../../components/ui/EmptyState';

interface RouteErrorBoundaryProps {
  children: ReactNode;
  homePath: string;
  onGoHome: () => void;
  resetKey: string;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

/**
 * SCR-ERROR unexpected error view (docs/09 §5).
 * Wraps the active route inside SCR-SHELL so the navigation frame stays usable.
 */
export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is displayed cleanly to the user via the fallback view.
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error !== null) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    const requestId =
      this.state.error instanceof ApiError ? this.state.error.requestId : undefined;

    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center py-8">
        <div className="w-full max-w-md rounded-md border border-border bg-surface shadow-xs">
          <EmptyState
            icon={<AlertTriangle />}
            message={
              requestId
                ? `Something went wrong on this page. Request ID: ${requestId}`
                : 'Something went wrong on this page.'
            }
            primaryAction={{
              label: 'Reload',
              onClick: () => window.location.reload(),
            }}
            secondaryAction={{
              label: 'Go to home',
              onClick: () => {
                this.setState({ error: null });
                this.props.onGoHome();
              },
            }}
          />
        </div>
      </div>
    );
  }
}
