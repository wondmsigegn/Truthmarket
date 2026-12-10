import assert from 'node:assert/strict';
import { generateKeyPairSync, KeyObject, sign } from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';
import authRoutes from '../src/routes/authRoutes';
import { User } from '../src/models/User';
import { Actors, call, freshWorld } from './helpers';

const CLIENT = 'test-client.apps.googleusercontent.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwkPub = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };

// Google's public keys, scripted. Every other address goes on to the helper's fetch.
const before = globalThis.fetch;
globalThis.fetch = (async (input: unknown, init?: unknown) => {
  if (String(input).startsWith('https://www.googleapis.com/oauth2/v3/certs')) {
    return new Response(JSON.stringify({ keys: [jwkPub] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return before(input as never, init as never);
}) as typeof fetch;

function tok(claims: Record<string, unknown> = {}, o: { key?: KeyObject; aud?: string; expired?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT', kid: 'k1' });
  const body = b64({ sub: 'g-1001', email: 'girma@gmail.com', email_verified: true, name: 'Girma Tadesse', iss: 'https://accounts.google.com', aud: o.aud ?? CLIENT, iat: now - 5, exp: o.expired ? now - 60 : now + 600, ...claims });
  const sig = sign('RSA-SHA256', Buffer.from(head + '.' + body), o.key ?? privateKey).toString('base64url');
  return head + '.' + body + '.' + sig;
}
const google = (body: Record<string, unknown>) => call(authRoutes, 'POST', '/google', { body });

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  process.env.GOOGLE_CLIENT_ID = CLIENT;
});
afterEach(() => { delete process.env.GOOGLE_CLIENT_ID; });

describe('Continue with Google', () => {
  it('the public client id is offered, and Google sign-in is off without it', async () => {
    assert.equal((await call(authRoutes, 'GET', '/google/config')).body.clientId, CLIENT);
    delete process.env.GOOGLE_CLIENT_ID;
    assert.equal((await call(authRoutes, 'GET', '/google/config')).body.clientId, '');
    assert.equal((await google({ credential: tok() })).status, 503);
  });

  it('a new person must give a valid mobile number, then gets an account; the next sign-in is the same account', async () => {
    const credential = tok();
    const first = await google({ credential });
    assert.equal(first.status, 400);
    assert.ok(JSON.stringify(first.body).includes('needsPhone'));
    assert.equal(await User.exists({ email: 'girma@gmail.com' }), null, 'nothing is created without a phone number');
    assert.equal((await google({ credential, phone: '12345' })).status, 400);

    const made = await google({ credential, phone: '0911 222 333' });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.ok(made.body.token);
    const u = (await User.findOne({ email: 'girma@gmail.com' }).lean())!;
    assert.equal(u.googleSub, 'g-1001');
    assert.equal(u.phone, '0911222333');
    assert.equal(u.role, 'user');
    assert.equal(u.isVerified, false, 'Google never skips the identity check');

    const again = await google({ credential: tok() });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.user.id, String(u._id));
  });

  it('an email that already has a password account is never merged', async () => {
    const r = await google({ credential: tok({ sub: 'g-2002', email: 'buyer@t.local' }), phone: '0911222333' });
    assert.equal(r.status, 409);
    const buyer = (await User.findOne({ email: 'buyer@t.local' }).lean())!;
    assert.equal(buyer.googleSub, undefined);
  });

  it('rejects a wrong audience, an unverified email, an expired token, a forged signature and rubbish', async () => {
    assert.equal((await google({ credential: tok({}, { aud: 'someone-elses-client' }), phone: '0911222333' })).status, 401);
    assert.equal((await google({ credential: tok({ email_verified: false }), phone: '0911222333' })).status, 401);
    assert.equal((await google({ credential: tok({}, { expired: true }), phone: '0911222333' })).status, 401);
    assert.equal((await google({ credential: tok({}, { key: stranger.privateKey }), phone: '0911222333' })).status, 401);
    assert.equal((await google({ credential: 'x'.repeat(40) })).status, 401);
    assert.equal(await User.exists({ email: 'girma@gmail.com' }), null);
  });

  it('a suspended account and a two-step-login account are still protected', async () => {
    await google({ credential: tok(), phone: '0911222333' });
    await User.updateOne({ email: 'girma@gmail.com' }, { $set: { twoFactorEnabled: true } });
    const need = await google({ credential: tok() });
    assert.equal(need.status, 401);
    assert.ok(JSON.stringify(need.body).includes('6-digit'), JSON.stringify(need.body));
    assert.equal(need.body.token, undefined, 'no session without the second step');
    await User.updateOne({ email: 'girma@gmail.com' }, { $set: { twoFactorEnabled: false, suspended: true } });
    assert.equal((await google({ credential: tok() })).status, 403);
  });
});
