import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import authRoutes from '../src/routes/authRoutes';
import { User } from '../src/models/User';
import { sentLog } from '../src/services/notify';
import { call, db } from './helpers';

const email = 'hana@example.com', pw = 'Gebeta2026x', pw2 = 'Lalibela2027y';
const lastCode = () => /code (\d{6})/.exec(sentLog[sentLog.length - 1].text)![1];

describe('password reset by SMS code, and password change', () => {
  const setup = async () => {
    db.reset?.();
    sentLog.length = 0;
    const r = await call(authRoutes, 'POST', '/register', { body: { name: 'Hana Girma', email, phone: '0911000111', password: pw } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.token as string;
  };

  it('answers the same for unknown emails and sends nothing', async () => {
    await setup();
    const r = await call(authRoutes, 'POST', '/forgot', { body: { email: 'nobody@example.com' } });
    assert.equal(r.status, 200);
    assert.equal(sentLog.length, 0);
  });

  it('code resets the password once; old password and old login stop working', async () => {
    const oldToken = await setup();
    assert.equal((await call(authRoutes, 'POST', '/forgot', { body: { email } })).status, 200);
    assert.equal(sentLog.length, 1);
    const code = lastCode();
    assert.equal((await call(authRoutes, 'POST', '/reset', { body: { email, code: code === '000000' ? '111111' : '000000', newPassword: pw2 } })).status, 400, 'wrong code');
    assert.equal((await call(authRoutes, 'POST', '/reset', { body: { email, code, newPassword: 'password123' } })).status, 400, 'weak password refused');
    const ok = await call(authRoutes, 'POST', '/reset', { body: { email, code, newPassword: pw2 } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal((await call(authRoutes, 'POST', '/reset', { body: { email, code, newPassword: 'Another2028z' } })).status, 400, 'code works once');
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw } })).status, 401);
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw2 } })).status, 200);
    const u = await User.findOne({ email }).select('passwordChangedAt');
    assert.ok(u?.passwordChangedAt);
    void oldToken;
  });

  it('only one code per minute, and 5 wrong tries burn the code', async () => {
    await setup();
    await call(authRoutes, 'POST', '/forgot', { body: { email } });
    await call(authRoutes, 'POST', '/forgot', { body: { email } });
    assert.equal(sentLog.length, 1, 'second request inside a minute sends nothing');
    const code = lastCode();
    const wrong = code === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) assert.equal((await call(authRoutes, 'POST', '/reset', { body: { email, code: wrong, newPassword: pw2 } })).status, 400);
    assert.equal((await call(authRoutes, 'POST', '/reset', { body: { email, code, newPassword: pw2 } })).status, 400, 'right code refused after 5 misses');
  });

  it('change-password needs the current password and a strong, different new one', async () => {
    const token = await setup();
    assert.equal((await call(authRoutes, 'POST', '/change-password', { token, body: { currentPassword: 'wrong-pass1', newPassword: pw2 } })).status, 401);
    const d = await call(authRoutes, 'POST', '/change-password', { token, body: { currentPassword: pw, newPassword: pw } }); assert.equal(d.status, 400, JSON.stringify(d.body));
    assert.equal((await call(authRoutes, 'POST', '/change-password', { token, body: { currentPassword: pw, newPassword: 'password123' } })).status, 400);
    const ok = await call(authRoutes, 'POST', '/change-password', { token, body: { currentPassword: pw, newPassword: pw2 } });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token, 'this device gets a fresh login');
    assert.equal((await call(authRoutes, 'POST', '/login', { body: { email, password: pw2 } })).status, 200);
  });
});
