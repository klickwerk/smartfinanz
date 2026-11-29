import { Component, type ReactNode } from 'react';

/** Fängt Fehler in einem Bereich ab, damit nicht die ganze App weiß wird. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Financebaby:', error); }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="glass rounded-[22px] p-5 flex flex-col gap-3">
        <div className="text-[17px] font-bold">Hoppla, dieser Bereich hat sich verschluckt.</div>
        <div className="text-[14px] text-ink-muted">Deine Daten sind sicher. Lade die Seite neu, dann sollte es wieder gehen.</div>
        <div className="text-xs text-ink-faint break-words">{this.state.error.message}</div>
        <button type="button" onClick={() => window.location.reload()} className="min-h-[46px] rounded-2xl bg-white/15 font-semibold">Neu laden</button>
      </div>
    );
  }
}
