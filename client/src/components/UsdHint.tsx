import { useSyncExternalStore } from 'react';
import { api } from '../api';

// tm-usd: small "≈ $X" hint next to ETB prices. Display only; every payment is in ETB.
// The rate is fetched once per session from our own server (/api/rate). No rate = no hint.
let rate: number | null = null;
let visible = true;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

try {
  visible = localStorage.getItem('tm_usd') !== 'off';
} catch {
  /* private mode */
}

function start() {
  if (started) return;
  started = true;
  try {
    const cached = Number(sessionStorage.getItem('tm_usd_rate'));
    if (Number.isFinite(cached) && cached > 1) rate = cached;
  } catch {
    /* ignore */
  }
  void api('/rate')
    .then((r: unknown) => {
      const n = Number((r as { etbPerUsd?: unknown } | null)?.etbPerUsd);
      if (Number.isFinite(n) && n > 1) {
        rate = n;
        try {
          sessionStorage.setItem('tm_usd_rate', String(n));
        } catch {
          /* ignore */
        }
        emit();
      }
    })
    .catch(() => undefined);
}

function subscribe(cb: () => void) {
  start();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function setUsdVisible(v: boolean) {
  visible = v;
  try {
    localStorage.setItem('tm_usd', v ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  emit();
}

export function useUsdVisible(): boolean {
  return useSyncExternalStore(subscribe, () => visible, () => true);
}

export default function UsdHint({ etb, inline = false }: { etb: number; inline?: boolean }) {
  const r = useSyncExternalStore(subscribe, () => rate, () => null);
  const show = useUsdVisible();
  if (!show || !r || !Number.isFinite(etb) || etb <= 0) return null;
  const usd = etb / r;
  const text = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: usd < 100 ? 2 : 0,
  }).format(usd);
  const tip = 'Estimate only. You pay in Ethiopian Birr (ETB).';
  if (inline) {
    return (
      <span className="ml-2 text-xs font-normal text-slate-500" title={tip}>
        (≈ {text})
      </span>
    );
  }
  return (
    <span className="mt-0.5 block text-xs font-medium tabular-nums text-slate-500" title={tip}>
      ≈ {text}
    </span>
  );
}
