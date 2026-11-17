import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Last line of defence: if a screen crashes, show a calm page with a reload button instead of a blank white screen. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen crashed', error.message, info.componentStack);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-6 text-center">
        <div>
          <h1 className="text-2xl font-extrabold">Something went wrong / የሆነ ችግር ተፈጥሯል</h1>
          <p className="mt-2 text-sm text-slate-600">Your money and orders are safe. Please reload the page. / ገንዘብዎና ትዕዛዞችዎ ደህና ናቸው። እባክዎ ገጹን ያድሱ።</p>
          <button type="button" onClick={() => window.location.assign('/')} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">
            Reload / አድስ
          </button>
        </div>
      </main>
    );
  }
}
