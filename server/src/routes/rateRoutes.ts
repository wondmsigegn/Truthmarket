import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../utils/http';

// tm-usd: approximate USD rate for display only. Payments are always in ETB.
// The rate comes from a free public service, is cached, and is never made up:
// if it cannot be fetched (or is older than 7 days) the answer is null and the site hides the dollar hints.
const router = Router();
const SOURCE = 'https://open.er-api.com/v6/latest/USD';
const FRESH_MS = 6 * 60 * 60 * 1000;
const MAX_STALE_MS = 7 * 24 * 60 * 60 * 1000;

let cache: { etbPerUsd: number; fetchedAt: number } | null = null;
let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(SOURCE, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!r.ok) return;
    const body = (await r.json()) as { result?: string; rates?: Record<string, unknown> };
    const n = Number(body?.rates?.ETB);
    if (body?.result === 'success' && Number.isFinite(n) && n > 1 && n < 100_000) {
      cache = { etbPerUsd: n, fetchedAt: Date.now() };
    }
  } catch {
    /* keep the previous rate, if any */
  } finally {
    clearTimeout(timer);
  }
}

router.get(
  '/',
  rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }),
  asyncHandler(async (_req, res) => {
    if (!cache || Date.now() - cache.fetchedAt > FRESH_MS) {
      if (!inflight) inflight = refresh().finally(() => { inflight = null; });
      await inflight;
    }
    if (!cache || Date.now() - cache.fetchedAt > MAX_STALE_MS) {
      res.json({ etbPerUsd: null });
      return;
    }
    res.set('Cache-Control', 'public, max-age=3600');
    res.json({ etbPerUsd: cache.etbPerUsd, updatedAt: new Date(cache.fetchedAt).toISOString(), source: 'exchangerate-api.com' });
  }),
);

export default router;
