/** Helpers for the picture a seller uploads and for the automatic website logo. */

/** The largest picture we store, in bytes. The app shrinks pictures to about 20 KB first. */
export const MAX_PHOTO_BYTES = 60_000;

/**
 * Accepts only a small JPEG sent as a data URL. Checks the real bytes (JPEG start and end markers),
 * not the text the client claims, and returns null for anything else.
 */
/** The largest dashboard screenshot we store (private, only the seller and admins can read it). */
export const MAX_SCREENSHOT_BYTES = 250_000;

export function decodeJpegDataUrl(value: unknown, maxBytes: number = MAX_PHOTO_BYTES): Buffer | null {
  if (typeof value !== 'string') return null;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m) return null;
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length < 100 || buf.length > maxBytes) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null;
  if (buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) return null;
  return buf;
}

/** The public logo address for a website domain, or null when the domain does not look valid. We never fetch it ourselves. */
export function faviconUrl(domain: string): string | null {
  const d = String(domain).trim().toLowerCase();
  if (d.length > 100 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d)) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`;
}
