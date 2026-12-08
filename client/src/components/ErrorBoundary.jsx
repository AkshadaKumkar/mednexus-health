import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle className="h-6 w-6" /></div>
        <h2 className="text-lg font-semibold text-slate-900">Something went wrong on this page</h2>
        <p className="mt-1 text-sm text-slate-500">The error has been logged. Your data is safe.</p>
        <button className="btn-primary mt-5" onClick={() => this.setState({ error: null })}><RotateCcw className="h-4 w-4" /> Try again</button>
      </div>
    );
  }
}
