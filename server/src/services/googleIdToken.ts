// tm-google
import { createPublicKey, verify, JsonWebKey } from 'crypto';

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let cache: { at: number; keys: Map<string, JsonWebKey> } | null = null;

/** Google's public signing keys (fixed address, cached for an hour). */
async function googleKeys(force = false): Promise<Map<string, JsonWebKey>> {
  if (!force && cache && Date.now() - cache.at < 3_600_000) return cache.keys;
  const r = await fetch(CERTS_URL);
  if (!r.ok) throw new Error('Google keys unavailable');
  const j = (await r.json()) as { keys: (JsonWebKey & { kid: string })[] };
  cache = { at: Date.now(), keys: new Map(j.keys.map((k) => [k.kid, k] as const)) };
  return cache.keys;
}

export interface GoogleProfile { sub: string; email: string; name: string }

/**
 * Checks a Google sign-in token ON THE SERVER: signature (Google's public keys), issuer, our own client id as audience, expiry,
 * and that Google says the email is verified. Anything else returns null. Nothing the browser says is trusted.
 */
export async function verifyGoogleIdToken(token: string, clientId: string): Promise<GoogleProfile | null> {
  try {
    const header = JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString('utf8')) as { kid?: unknown };
    const kid = typeof header.kid === 'string' ? header.kid : undefined;
    if (!kid) return null;
    let jwk = (await googleKeys()).get(kid);
    if (!jwk) jwk = (await googleKeys(true)).get(kid);
    if (!jwk) return null;
    const pub = createPublicKey({ key: jwk, format: 'jwk' });
    const parts = token.split('.');
    if (parts.length !== 3 || (header as { alg?: unknown }).alg !== 'RS256') return null;
    if (!verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), pub, Buffer.from(parts[2], 'base64url'))) return null;
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      iss?: unknown; aud?: unknown; exp?: unknown; sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown;
    };
    const audiences = Array.isArray(p.aud) ? p.aud : [p.aud];
    const now = Math.floor(Date.now() / 1000);
    if (!audiences.includes(clientId)) return null;
    if (p.iss !== 'https://accounts.google.com' && p.iss !== 'accounts.google.com') return null;
    if (typeof p.exp !== 'number' || p.exp < now - 30) return null;
    const verified = p.email_verified === true || p.email_verified === 'true';
    if (typeof p.sub !== 'string' || typeof p.email !== 'string' || !verified) return null;
    const email = p.email.trim().toLowerCase();
    const name = typeof p.name === 'string' && p.name.trim().length >= 2 ? p.name.trim().slice(0, 80) : email.split('@')[0].slice(0, 80);
    return { sub: p.sub, email, name };
  } catch (e) {
    console.warn('google token rejected:', e instanceof Error ? e.message : 'unknown');
    return null;
  }
}
