import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { stripOperators, apiSecurityHeaders } from '../src/middleware/sanitize';

describe('NoSQL injection guard', () => {
  it('removes $operators and dotted keys at any depth, keeps normal data', () => {
    const out = stripOperators({ email: { $ne: null }, name: 'Abebe', nested: { ok: 1, '$where': 'x', 'a.b': 2 }, list: [{ $gt: 1, v: 2 }] }) as Record<string, any>;
    assert.deepEqual(out.email, {});
    assert.equal(out.name, 'Abebe');
    assert.deepEqual(out.nested, { ok: 1 });
    assert.deepEqual(out.list, [{ v: 2 }]);
  });
  it('drops prototype pollution keys', () => {
    const out = stripOperators(JSON.parse('{"__proto__":{"admin":true},"constructor":{"x":1},"a":1}')) as Record<string, unknown>;
    assert.deepEqual(Object.keys(out), ['a']);
    assert.equal(({} as Record<string, unknown>).admin, undefined);
  });
});

describe('API security headers', () => {
  it('sets no-store, no referrer and locks powerful browser features', () => {
    const h: Record<string, string> = {};
    apiSecurityHeaders({} as never, { setHeader: (k: string, v: string) => (h[k] = v) } as never, () => undefined);
    assert.equal(h['Cache-Control'], 'no-store');
    assert.equal(h['Referrer-Policy'], 'no-referrer');
    assert.match(h['Permissions-Policy'], /camera=\(\)/);
    assert.equal(h['X-Content-Type-Options'], 'nosniff');
  });
});

import authRoutes from '../src/routes/authRoutes';
import { User } from '../src/models/User';
import { call, db } from './helpers';

describe('login lockout and password rules', () => {
  const signup = (over: Record<string, unknown> = {}) =>
    call(authRoutes, 'POST', '/register', { body: { name: 'Sara Bekele', email: 'sara@example.com', phone: '0912345678', password: 'Gebeta2026x', ...over } });

  it('rejects common passwords and passwords containing the email name', async () => {
    assert.equal((await signup({ password: 'password123' })).status, 400);
    assert.equal((await signup({ password: 'sara12345abc' })).status, 400);
  });

  it('pauses the account after 5 wrong passwords, even for the right password, then a good login resets the counter', async () => {
    db.reset?.();
    const ok = await signup();
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    for (let i = 0; i < 2; i++) assert.equal((await call(authRoutes, 'POST', '/login', { body: { email: 'sara@example.com', password: 'wrong-pass1' } })).status, 401);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email: 'sara@example.com', password: 'Gebeta2026x' } })).status, 200);
    for (let i = 0; i < 5; i++) assert.equal((await call(authRoutes, 'POST', '/login', { body: { email: 'sara@example.com', password: 'wrong-pass1' } })).status, 401);
    const locked = await call(authRoutes, 'POST', '/login', { body: { email: 'sara@example.com', password: 'Gebeta2026x' } });
    assert.equal(locked.status, 429, 'correct password is refused while paused');
    await User.updateOne({ email: 'sara@example.com' }, { $set: { loginLockUntil: new Date(Date.now() - 1000) } });
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email: 'sara@example.com', password: 'Gebeta2026x' } })).status, 200, 'works again after the pause');
  });

  it('an unknown email gets the same error as a wrong password (no account enumeration)', async () => {
    const r = await call(authRoutes, 'POST', '/login', { body: { email: 'nobody@example.com', password: 'whatever12' } });
    assert.equal(r.status, 401);
  });
});

import { base32Decode, hotp, stepOf, verifyTotp, encryptSecret, decryptSecret } from '../src/services/totp';
import { requireAdmin } from '../src/middleware/auth';
import { config } from '../src/config';

describe('authenticator-app two-step login (TOTP)', () => {
  it('matches the RFC 6238 test vector and tolerates one step of drift only', () => {
    // RFC 6238 SHA-1 secret "12345678901234567890", T=59s -> 94287082 (8 digits); the last 6 are 287082
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    assert.equal(hotp(secret, 1), '287082');
    assert.equal(verifyTotp(secret, '287082', 0, 59_000), 1);
    assert.equal(verifyTotp(secret, '287082', 0, 59_000 + 30_000), 1, 'one step late is accepted');
    assert.equal(verifyTotp(secret, '287082', 0, 59_000 + 90_000), null, 'three steps late is refused');
    assert.equal(verifyTotp(secret, '287082', 1, 59_000), null, 'a step already used cannot be replayed');
    assert.equal(verifyTotp(secret, '12345', 0, 59_000), null);
    assert.ok(base32Decode(secret).length === 20);
  });

  it('the stored secret is encrypted and round-trips', () => {
    const enc = encryptSecret('JBSWY3DPEHPK3PXP');
    assert.ok(!enc.includes('JBSWY3DPEHPK3PXP'));
    assert.equal(decryptSecret(enc), 'JBSWY3DPEHPK3PXP');
  });

  const email = 'dawit@example.com', pw = 'Gebeta2026x';
  const cur = (secret: string, off = 0) => hotp(secret, stepOf(Date.now()) + off);

  it('setup -> enable -> login needs the code; replay and wrong codes fail; recovery codes work once; disable needs password+code', async () => {
    db.reset?.();
    const r = await call(authRoutes, 'POST', '/register', { body: { name: 'Dawit Haile', email, phone: '0911223344', password: pw } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const token = r.body.token;

    const setup = await call(authRoutes, 'POST', '/2fa/setup', { token });
    assert.equal(setup.status, 200, JSON.stringify(setup.body));
    assert.match(setup.body.otpauthUrl, /^otpauth:\/\/totp\//);
    const secret = setup.body.secret as string;

    assert.equal((await call(authRoutes, 'POST', '/2fa/enable', { token, body: { code: '000000' } })).status, 400, 'wrong first code does not switch it on');
    const en = await call(authRoutes, 'POST', '/2fa/enable', { token, body: { code: cur(secret) } });
    assert.equal(en.status, 200, JSON.stringify(en.body));
    assert.equal(en.body.recoveryCodes.length, 8);
    const stored = JSON.stringify(db.all('User'));
    assert.ok(!stored.includes(secret), 'secret is not stored in plain text');
    for (const c of en.body.recoveryCodes) assert.ok(!stored.includes(c), 'recovery codes are stored hashed');

    // password alone is no longer enough
    const noCode = await call(authRoutes, 'POST', '/login', { body: { email, password: pw } });
    assert.equal(noCode.status, 401);
    assert.equal(noCode.body.details?.twoFactorRequired, true);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: '123456' } })).status, 401);

    // the code used at enable time is already spent; the next step's code works once
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: cur(secret) } })).status, 401, 'replay of the setup code is refused');
    const good = cur(secret, 1);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: good } })).status, 200);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: good } })).status, 401, 'same code twice is refused');

    // recovery code: once only
    const rc = en.body.recoveryCodes[0];
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: rc } })).status, 200);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: rc } })).status, 401);

    // disabling needs password AND a code
    assert.equal((await call(authRoutes, 'POST', '/2fa/disable', { token, body: { password: 'wrong-pass1', code: en.body.recoveryCodes[1] } })).status, 401);
    assert.equal((await call(authRoutes, 'POST', '/2fa/disable', { token, body: { password: pw, code: '999999' } })).status, 401);
    assert.equal((await call(authRoutes, 'POST', '/2fa/disable', { token, body: { password: pw, code: en.body.recoveryCodes[1] } })).status, 200);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw } })).status, 200);
  });

  it('wrong two-step codes count toward the account pause', async () => {
    db.reset?.();
    const r = await call(authRoutes, 'POST', '/register', { body: { name: 'Dawit Haile', email, phone: '0911223344', password: pw } });
    const setup = await call(authRoutes, 'POST', '/2fa/setup', { token: r.body.token });
    await call(authRoutes, 'POST', '/2fa/enable', { token: r.body.token, body: { code: cur(setup.body.secret) } });
    for (let i = 0; i < 5; i++) await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: '000000' } });
    const locked = await call(authRoutes, 'POST', '/login', { body: { email, password: pw, code: cur(setup.body.secret, 1) } });
    assert.equal(locked.status, 429);
  });

  it('admins are blocked from the admin area until two-step login is on (when required)', async () => {
    const run = (twoFactorEnabled: boolean) => {
      let err: { status?: number } | undefined, passed = false;
      requireAdmin({ user: { id: 'a', role: 'admin', twoFactorEnabled } } as never, {} as never, ((e?: { status?: number }) => { if (e) err = e; else passed = true; }) as never);
      return { err, passed };
    };
    const prev = config.adminTwoFactorRequired;
    (config as { adminTwoFactorRequired: boolean }).adminTwoFactorRequired = true;
    assert.equal(run(false).err?.status, 403);
    assert.equal(run(true).passed, true);
    (config as { adminTwoFactorRequired: boolean }).adminTwoFactorRequired = false;
    assert.equal(run(false).passed, true);
    (config as { adminTwoFactorRequired: boolean }).adminTwoFactorRequired = prev;
  });
});

import { weakSecretProblem } from '../src/utils/secretStrength';
describe('secret strength check (JWT_SECRET in production)', () => {
  it('rejects short, patterned and placeholder secrets and accepts a random one', () => {
    assert.ok(weakSecretProblem('short'));
    assert.ok(weakSecretProblem('a'.repeat(40)));
    assert.ok(weakSecretProblem('change-me-change-me-change-me-change-me'));
    assert.ok(weakSecretProblem('MyVerySecretPasswordForTheSite_2026_xyz'));
    assert.equal(weakSecretProblem('f3a9c1e07b5d48a2916e0c7d3b8a4f15c2e6d9071a3b5c8e'), null);
  });
});
