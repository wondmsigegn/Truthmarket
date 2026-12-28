import { setUsdVisible, useUsdVisible } from './UsdHint';

/** Small "$" button: show/hide the approximate dollar amounts. Display only. */
export default function UsdToggle() {
  const on = useUsdVisible();
  return (
    <button
      type="button"
      onClick={() => setUsdVisible(!on)}
      aria-pressed={on}
      title={on ? 'Hide USD estimates' : 'Show USD estimates'}
      aria-label={on ? 'Hide USD estimates' : 'Show USD estimates'}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-400/40 text-sm font-bold transition ${on ? 'text-emerald-500' : 'opacity-50'}`}
    >
      $
    </button>
  );
}
