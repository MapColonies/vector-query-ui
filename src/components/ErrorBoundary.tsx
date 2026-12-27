import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** What to show instead of the part that failed. */
  fallback: (message: string) => ReactNode;
}

/** Keeps a render failure to the part it wraps instead of blanking the page. */
export default class ErrorBoundary extends Component<Props, { message: string | null }> {
  public state = { message: null as string | null };

  public static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  public componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Render failed', error, info.componentStack);
  }

  public render() {
    return this.state.message === null ? this.props.children : this.props.fallback(this.state.message);
  }
}
