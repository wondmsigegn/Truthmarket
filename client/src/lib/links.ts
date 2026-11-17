/** Optional public Telegram link for support (set VITE_TELEGRAM_URL in Vercel, e.g. https://t.me/yourname). Buttons that use it are hidden when it is not set. */
const raw = (import.meta.env.VITE_TELEGRAM_URL as string | undefined)?.trim();
export const TELEGRAM_URL: string | null = raw && /^https:\/\/t\.me\/[A-Za-z0-9_+/]+$/.test(raw) ? raw : null;
