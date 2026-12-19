import crypto from 'crypto';
import { sendTelegramToAdmins } from './notify';

/**
 * Error reporting. Three outputs, all optional and all best effort (reporting must never crash or slow the API):
 *  1. A structured JSON line in the log (always).
 *  2. Sentry, when SENTRY_DSN is set (envelope API, no SDK dependency).
 *  3. A Telegram alert to the admin chat for server errors, at most one per distinct error every 10 minutes.
 * Only the error message and stack are sent: never request bodies, headers, tokens or user data. Obvious secrets in the
 * text (Bearer tokens, long digit runs such as phone/ID/card numbers, email addresses) are masked first.
 */
export const scrub = (s: string): string =>
  s
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\d{9,}/g, '[number]')
    .replace(/(token|secret|password|key)=([^&\s]+)/gi, '$1=[redacted]');

/**
 * Honeybadger (optional): active only when HONEYBADGER_API_KEY is set.
 * Plain HTTPS call, no SDK. Only the scrubbed message and stack are sent,
 * never request bodies, headers, tokens or user data.
 */
async function toHoneybadger(err: Error, where: string): Promise<void> {
  const key = process.env.HONEYBADGER_API_KEY;
  if (!key) return;
  const backtrace = scrub(err.stack ?? '')
    .split('\n')
    .slice(1, 21)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const m = /^\s*at (?:(.+?) \()?(.+?):(\d+):\d+\)?\s*$/.exec(line);
      return m
        ? { method: m[1] ?? where, file: m[2], number: m[3] }
        : { method: where, file: line.trim().slice(0, 200), number: '0' };
    });
  const body = JSON.stringify({
    notifier: { name: 'truth-market-monitor', version: '1.0.0' },
    error: {
      class: err.name,
      message: scrub(`${where}: ${err.message}`).slice(0, 1000),
      tags: [where],
      backtrace,
    },
    server: { environment_name: process.env.NODE_ENV ?? 'development' },
  });
  await fetch('https://api.honeybadger.io/v1/notices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': key,
      'User-Agent': 'truth-market-monitor 1.0.0; node; linux',
    },
    body,
    signal: AbortSignal.timeout(5_000),
  });
}

const lastAlert = new Map<string, number>();
const ALERT_EVERY_MS = 10 * 60_000;

function parseDsn(dsn: string): { key: string; url: string } | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, '');
    if (!u.username || !project) return null;
    return { key: u.username, url: `${u.protocol}//${u.host}/api/${project}/envelope/` };
  } catch {
    return null;
  }
}

async function toSentry(err: Error, where: string): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const p = parseDsn(dsn);
  if (!p) return;
  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: Date.now() / 1000,
    platform: 'node',
    level: 'error',
    environment: process.env.NODE_ENV ?? 'development',
    server_name: 'truth-market-api',
    message: scrub(`${where}: ${err.message}`),
    exception: { values: [{ type: err.name, value: scrub(err.message), stacktrace: undefined }] },
    extra: { stack: scrub(err.stack ?? '').slice(0, 6000) },
  };
  const body = [JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString() }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
  await fetch(p.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-sentry-envelope', 'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${p.key}, sentry_client=truth-market/1.0` },
    body,
    signal: AbortSignal.timeout(5_000),
  });
}

/** Never throws, never awaits anything the caller must wait for. */
export function reportError(err: unknown, where = 'server'): void {
  const e = err instanceof Error ? err : new Error(String(err));
  console.error(JSON.stringify({ level: 'error', where, name: e.name, message: scrub(e.message), stack: scrub(e.stack ?? '').split('\n').slice(0, 8).join(' | ') }));
  if (process.env.NODE_ENV === 'test') return;
  void toSentry(e, where).catch(() => undefined);
  void toHoneybadger(e, where).catch(() => undefined);
  const sig = `${where}:${e.name}:${scrub(e.message).slice(0, 80)}`;
  const now = Date.now();
  if (now - (lastAlert.get(sig) ?? 0) > ALERT_EVERY_MS) {
    lastAlert.set(sig, now);
    void sendTelegramToAdmins(`🔴 Server error (${where}): ${scrub(e.message).slice(0, 300)}`).catch(() => undefined);
  }
}

/** Last time the background sweeper finished a pass; the readiness check uses it to notice a stuck worker. */
export const heartbeat = { sweepAt: 0 };
