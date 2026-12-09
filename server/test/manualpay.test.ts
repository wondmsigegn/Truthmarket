import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import adminRoutes from '../src/routes/adminRoutes';
import escrowRoutes from '../src/routes/escrowRoutes';
import manualPayRoutes from '../src/routes/manualPayRoutes';
import myPaymentsRoutes from '../src/routes/myPaymentsRoutes';
import receiptRoutes from '../src/routes/receiptRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Listing } from '../src/models/Listing';
import { PaymentReceipt } from '../src/models/PaymentReceipt';
import { settlePayment } from '../src/services/escrowService';
import { Actors, call, db, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  process.env.PAYMENT_MODE = 'manual';
  process.env.MANUAL_PAY_INSTRUCTIONS = 'Test bank\\nAccount 000\\nTest Name';
});
afterEach(() => {
  delete process.env.PAYMENT_MODE;
  delete process.env.MANUAL_PAY_INSTRUCTIONS;
});

const png = (size = 4_000) => 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(size, 1)]).toString('base64');

/** The buyer places an order in manual (bank transfer) mode. */
async function place(price = 5_000, token = w.buyer.token) {
  const listingId = await makeListing(w.seller.id, price, `Channel ${price} ${Math.random().toString(36).slice(2, 6)}`);
  const r = await call(escrowRoutes, 'POST', '/', { token, body: { listingId } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const o = (await EscrowOrder.findById(r.body.order._id).lean())!;
  return { listingId, orderId: String(o._id), txRef: o.txRef, total: o.totalETB, response: r };
}
const receipt = (orderId: string, over: Record<string, unknown> = {}, token = w.buyer.token) =>
  call(receiptRoutes, 'POST', '/', {
    token,
    body: { orderId, imageDataUrl: png(), reference: 'ft 2610 123456', payerName: 'Abebe Kebede', payerPhone: '+251 91 100 0002', telegram: '@abebe_k', ...over },
  });
const confirm = (orderId: string, body: unknown, token = w.admin.token) => call(adminRoutes, 'POST', `/manual-pay/${orderId}/confirm`, { token, body });
const status = async (orderId: string) => (await EscrowOrder.findById(orderId).lean())!.status;

describe('manual (bank transfer) payment mode', () => {
  it('placing an order creates a pending manual order: no Chapa call, no payment link, a longer hold', async () => {
    const { orderId, response } = await place();
    assert.equal(response.body.checkoutUrl, null);
    assert.equal(provider.initialized.length, 0, 'the payment provider is never contacted');
    const o = (await EscrowOrder.findById(orderId).lean())!;
    assert.equal(o.status, 'PENDING_PAYMENT');
    assert.equal(o.paymentMethod, 'manual');
    assert.ok(new Date(o.expiresAt).getTime() - Date.now() > 40 * 3600 * 1000, 'the buyer has time to pay by bank');
  });

  it('refuses to start when no payment instructions are configured', async () => {
    delete process.env.MANUAL_PAY_INSTRUCTIONS;
    const listingId = await makeListing(w.seller.id, 5_000);
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    assert.equal(r.status, 503);
    assert.equal((await Listing.findById(listingId).lean())!.status, 'active', 'the listing was not locked');
  });

  it('only the buyer sees the instructions, the exact amount and the payment code', async () => {
    const { orderId, txRef, total } = await place();
    const mine = await call(manualPayRoutes, 'GET', `/order/${orderId}`, { token: w.buyer.token });
    assert.equal(mine.status, 200, JSON.stringify(mine.body));
    assert.equal(mine.body.totalETB, total);
    assert.equal(mine.body.txRef, txRef);
    assert.ok(String(mine.body.instructions).includes('Account 000'));
    assert.equal((await call(manualPayRoutes, 'GET', `/order/${orderId}`, { token: w.other.token })).status, 404);
    assert.equal((await call(manualPayRoutes, 'GET', `/order/${orderId}`, { token: w.seller.token })).status, 404);
    assert.equal((await call(manualPayRoutes, 'GET', `/order/${orderId}`)).status, 401);
  });

  it('a receipt needs the transaction number, payer name, phone and Telegram username, and stores them cleaned', async () => {
    const { orderId } = await place();
    assert.equal((await receipt(orderId, { reference: undefined })).status, 400, 'transaction number required');
    assert.equal((await receipt(orderId, { payerName: 'A' })).status, 400, 'name required');
    assert.equal((await receipt(orderId, { payerPhone: '12345' })).status, 400, 'phone must look like an Ethiopian number');
    assert.equal((await receipt(orderId, { telegram: 'ab' })).status, 400, 'telegram username too short');
    assert.equal((await receipt(orderId, { telegram: 'bad name!' })).status, 400, 'telegram username has bad characters');
    const ok = await receipt(orderId);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    const saved = (await PaymentReceipt.findOne({ order: orderId }).lean())!;
    assert.equal(saved.reference, 'FT2610123456');
    assert.equal(saved.payerPhone, '0911000002');
    assert.equal(saved.telegram, 'abebe_k');
    assert.equal(await status(orderId), 'PENDING_PAYMENT', 'a receipt alone never marks the order paid');
  });

  it('the same transaction number cannot be used for a second order', async () => {
    const a = await place();
    const b = await place();
    assert.equal((await receipt(a.orderId)).status, 201);
    assert.equal((await receipt(b.orderId)).status, 409);
  });

  it('nothing makes the order paid except an administrator: not the buyer, not the webhook, not the sweeper', async () => {
    const { orderId, txRef, total } = await place();
    await receipt(orderId);
    provider.pay(txRef, { amount: total });
    const { rawBody, headers } = signedWebhook(txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    await settlePayment(txRef, 'sweeper');
    assert.equal(await status(orderId), 'PENDING_PAYMENT');
    for (const token of [w.buyer.token, w.seller.token, w.other.token]) {
      assert.equal((await confirm(orderId, { reference: 'FT2610123456', amountETB: total }, token)).status, 403);
    }
    assert.equal((await confirm(orderId, { reference: 'FT2610123456', amountETB: total }, '')).status, 401);
    assert.equal(await status(orderId), 'PENDING_PAYMENT');
  });

  it('the administrator confirms the exact amount: the order goes into escrow once and the ledger is written', async () => {
    const { orderId, total } = await place();
    await receipt(orderId);
    assert.equal((await confirm(orderId, { reference: 'FT2610123456', amountETB: total - 1 })).status, 409, 'wrong amount');
    assert.equal(await status(orderId), 'PENDING_PAYMENT');
    const ok = await confirm(orderId, { reference: 'ft 2610 123456', amountETB: total });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const o = (await EscrowOrder.findById(orderId).lean())!;
    assert.equal(o.status, 'FUNDS_HELD_IN_ESCROW');
    assert.equal(o.chapaReference, 'MANUAL:FT2610123456');
    assert.equal(o.paidETB, total);
    assert.ok(db.all('LedgerEntry').some((r: { order: unknown }) => String(r.order) === orderId), 'ledger rows exist');
    assert.equal((await confirm(orderId, { reference: 'FT2610123456', amountETB: total })).status, 409, 'cannot confirm twice');
    assert.equal(db.all('LedgerEntry').filter((r: { order: unknown; type: string }) => String(r.order) === orderId && r.type === 'seller_escrow').length, 1);
    const audits = db.all('AuditLog').filter((a: { action: string }) => a.action === 'payment.manual_confirm');
    assert.equal(audits.length, 1, 'the confirmation is audited');
  });

  it('one transaction number cannot confirm two different orders', async () => {
    const a = await place();
    const b = await place();
    assert.equal((await confirm(a.orderId, { reference: 'FT999999', amountETB: a.total })).status, 200);
    assert.equal((await confirm(b.orderId, { reference: 'ft 999999', amountETB: b.total })).status, 409);
    assert.equal(await status(b.orderId), 'PENDING_PAYMENT');
  });

  it('rejecting cancels the order and puts the listing back on sale', async () => {
    const { orderId, listingId } = await place();
    assert.equal((await call(adminRoutes, 'POST', `/manual-pay/${orderId}/reject`, { token: w.buyer.token, body: {} })).status, 403);
    const r = await call(adminRoutes, 'POST', `/manual-pay/${orderId}/reject`, { token: w.admin.token, body: {} });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(await status(orderId), 'CANCELLED');
    assert.equal((await Listing.findById(listingId).lean())!.status, 'active');
  });

  it('the buyer dashboard counts only confirmed payments, and only the buyer sees them', async () => {
    const a = await place();
    const b = await place();
    assert.equal((await call(myPaymentsRoutes, 'GET', '/', { token: w.buyer.token })).body.totalETB, 0, 'pending does not count');
    await confirm(a.orderId, { reference: 'FT111111', amountETB: a.total });
    const mine = await call(myPaymentsRoutes, 'GET', '/', { token: w.buyer.token });
    assert.equal(mine.body.totalETB, a.total);
    assert.equal(mine.body.count, 1);
    assert.equal((await call(myPaymentsRoutes, 'GET', '/', { token: w.other.token })).body.totalETB, 0);
    assert.equal((await call(myPaymentsRoutes, 'GET', '/')).status, 401);
    assert.equal(await status(b.orderId), 'PENDING_PAYMENT');
  });
});

describe('manual mode off', () => {
  it('without PAYMENT_MODE=manual the manual endpoints do nothing and an admin cannot confirm', async () => {
    const { orderId, total } = await place();
    delete process.env.PAYMENT_MODE;
    assert.equal((await call(manualPayRoutes, 'GET', `/order/${orderId}`, { token: w.buyer.token })).status, 404);
    assert.equal((await confirm(orderId, { reference: 'FT222222', amountETB: total })).status, 409);
    assert.equal(await status(orderId), 'PENDING_PAYMENT');
    assert.equal((await call(manualPayRoutes, 'GET', '/status')).body.on, false);
  });
});
