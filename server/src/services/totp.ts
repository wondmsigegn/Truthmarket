import crypto from 'crypto';
import { config } from '../config';

/**
 * Two-step login with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password ...).
 * RFC 6238 time-based one-time passwords: SHA-1, 6 digits, 30 second steps, no SMS provider and no extra cost.
 * Pure Node crypto, no dependency. The secret is stored encrypted (AES-256-GCM); recovery codes are stored hashed.
 */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP_SECONDS = 30;

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Invalid base32');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newSecret = (): string => base32Encode(crypto.randomBytes(20));

export function hotp(secretB32: string, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, '0');
}

export const stepOf = (nowMs: number) => Math.floor(nowMs / 1000 / STEP_SECONDS);

/**
 * Checks a 6-digit code, allowing one step of clock drift either side. Returns the matched step, or null.
 * `lastStep` blocks replay: a code (step) already used for a login can never be used again.
 */
export function verifyTotp(secretB32: string, code: string, lastStep = 0, nowMs = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepOf(nowMs);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= lastStep) continue;
    const expected = Buffer.from(hotp(secretB32, step));
    const given = Buffer.from(code);
    if (crypto.timingSafeEqual(expected, given)) return step;
  }
  return null;
}

export const otpauthUrl = (email: string, secretB32: string) =>
  `otpauth://totp/Truth%20Market:${encodeURIComponent(email)}?secret=${secretB32}&issuer=Truth%20Market&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;

const key = () => crypto.createHash('sha256').update(process.env.TWOFA_ENC_KEY || `twofa:${config.jwtSecret}`).digest();

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}

export function decryptSecret(stored: string): string {
  const [iv, tag, enc] = stored.split('.').map((p) => Buffer.from(p, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export const hashRecovery = (code: string) => crypto.createHash('sha256').update(`rc:${code.replace(/[\s-]/g, '').toUpperCase()}`).digest('hex');

/** Eight single-use recovery codes, shown once. Returns the plain codes and the hashes to store. */
export function newRecoveryCodes(): { plain: string[]; hashes: string[] } {
  const plain = Array.from({ length: 8 }, () => {
    const raw = base32Encode(crypto.randomBytes(5)).slice(0, 8);
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
  return { plain, hashes: plain.map(hashRecovery) };
}
