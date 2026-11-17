import { useEffect, useState } from 'react';
import { api } from '../api';

export interface AppConfig {
  inspectionHours: number;
  /** 1 USD in ETB, for website revenue entered in dollars. */
  usdToEtb: number;
  /** 'demo' = no payment provider configured (payments are switched off), 'test' = provider test keys (no real money), 'live' = real money. From the server so a non-live site is always labelled. */
  paymentsMode: 'demo' | 'test' | 'live';
}

const FALLBACK: AppConfig = { inspectionHours: 78, usdToEtb: 140, paymentsMode: 'demo' };
let cache: AppConfig | null = null;
let inflight: Promise<AppConfig> | null = null;

export function useAppConfig(): AppConfig {
  const [cfg, setCfg] = useState<AppConfig>(cache ?? FALLBACK);
  useEffect(() => {
    if (cache) return;
    inflight ??= api<AppConfig>('/config')
      .then((c) => (cache = c))
      .catch(() => FALLBACK);
    let alive = true;
    inflight.then((c) => alive && setCfg(c));
    return () => {
      alive = false;
    };
  }, []);
  return cfg;
}

export const pct = (rate: number) => `${Math.round(rate * 1000) / 10}%`;
