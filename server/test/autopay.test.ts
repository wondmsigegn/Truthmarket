import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createHmac } from 'node:crypto';
import escrowRoutes from '../src/routes/escrowRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { config } from '../src/config';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Withdrawal } from '../src/models/Withdrawal';
import { encryptText } from '../src/services/kycCrypto';
import { refundOrder, runSweep, startAutoRefund } from '../src/services/escrowService';
import { getWallet, reconcileAutoPayouts, startAutoPayout } from '../src/services/payoutService';
import { sentLog } from '../src/services/notify';
import { Actors, call, db, freshWorld, makeListing, provider, signedWebhook } from './helpers';

const cfg = config as unknown as { payout: { auto: { enabled: boolean; maxETB: number } }; refunds: { auto: boolean } };
let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  sentLog.length = 0;
  cfg.payout.auto.enabled = true;
  cfg.payout.auto.maxETB = 20_000;
  cfg.refunds.auto = true;
});

/** A seller with released money and a withdrawal request waiting (as requestWithdrawal leaves it). */
async function pendingWithdrawal(amount = 900, method = 'telebirr', account = '0911223344') {
  // 1,000 ETB sale completed: seller share 900 released
  const listingId = await makeListing(w.seller.id, 1_000);
  const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
  const o = await EscrowOrder.findById(r.body.order._id).lean();
  provider.pay(o!.txRef);
  const { rawBody, headers } = signedWebhook(o!.txRef);
  await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
  await call(escrowRoutes, 'POST', `/${o!._id}/markTransferred`, { token: w.seller.token, body: { handoverNote: 'Gave the admin rights and the login on the phone.' } });
  await call(escrowRoutes, 'POST', `/${o!._id}/confirmReceipt`, { token: w.buyer.token });
  const wd = await Withdrawal.create({ user: w.seller.id, amountETB: amount, method, accountName: 'Seller Name', accountEnc: encryptText(account, w.seller.id), accountLast4: account.slice(-4) });
  return { id: String(wd._id), order: o! };
}
const wdOf = (id: string) => Withdrawal.findById(id).lean();

describe('automatic seller payouts', () => {
  it('sends exactly one transfer with a stable reference, then marks it paid only after the provider confirms', async () => {
    const { id } = await pendingWithdrawal(900);
    assert.equal(await startAutoPayout(id), 'processing');
    assert.equal(provider.transfers.length, 1);
    assert.equal(provider.transfers[0].reference, `tm-wd-${id}`);
    assert.equal(provider.transfers[0].amount, 900);
    assert.equal(provider.transfers[0].accountNumber, '0911223344');
    assert.equal(String(provider.transfers[0].bankCode), '855', 'bank code resolved from the provider list');
    assert.equal((await wdOf(id))!.status, 'processing', 'not paid yet: only queued');

    // a second start (double click, second server) sends nothing more
    assert.equal(await startAutoPayout(id), 'manual');
    assert.equal(provider.transfers.length, 1);

    await reconcileAutoPayouts();
    assert.equal((await wdOf(id))!.status, 'processing', 'still pending at the provider');
    provider.transferState.set(`tm-wd-${id}`, 'success');
    await reconcileAutoPayouts();
    await reconcileAutoPayouts();
    const done = (await wdOf(id))!;
    assert.equal(done.status, 'paid');
    assert.match(String(done.paymentReference), /^CHT-/);
    assert.equal(db.all('PayoutEntry').filter((e: { type: string }) => e.type === 'payout_completed').length, 1, 'one payout record, however often it is reconciled');
  });

  it('is off by default, above the limit, or for an unknown bank code: stays with an administrator', async () => {
    const a = await pendingWithdrawal(900);
    cfg.payout.auto.enabled = false;
    assert.equal(await startAutoPayout(a.id), 'manual');
    assert.equal(provider.transfers.length, 0);
    cfg.payout.auto.enabled = true;
    cfg.payout.auto.maxETB = 500;
    assert.equal(await startAutoPayout(a.id), 'manual');
    assert.match(String((await wdOf(a.id))!.autoNote), /automatic limit/);
    cfg.payout.auto.maxETB = 20_000;
    await Withdrawal.updateOne({ _id: a.id }, { $set: { method: 'zemen' } });
    assert.equal(await startAutoPayout(a.id), 'manual');
    assert.match(String((await wdOf(a.id))!.autoNote), /bank code/);
    assert.equal(provider.transfers.length, 0);
    assert.equal((await wdOf(a.id))!.status, 'requested');
  });

  it('a clear refusal (e.g. not enough Chapa balance) returns it to the admin queue and the money stays reserved', async () => {
    const { id } = await pendingWithdrawal(900);
    provider.transferMode = 'reject';
    assert.equal(await startAutoPayout(id), 'manual');
    const d = (await wdOf(id))!;
    assert.equal(d.status, 'requested');
    assert.match(String(d.autoNote), /Insufficient balance/);
    assert.ok(sentLog.some((m) => m.channel === 'telegram' && /needs a person/.test(m.text)), 'admins are alerted');
    assert.equal((await getWallet(w.seller.id)).pendingETB, 900);
  });

  it('a timeout stays "processing" (never re-sent); later the provider has no record, so after 15 minutes it goes to an admin', async () => {
    const { id } = await pendingWithdrawal(900);
    provider.transferMode = 'unknown';
    assert.equal(await startAutoPayout(id), 'processing');
    assert.equal(provider.transfers.length, 0);
    await reconcileAutoPayouts();
    assert.equal((await wdOf(id))!.status, 'processing', 'too early to give up');
    await Withdrawal.updateOne({ _id: id }, { $set: { autoStartedAt: new Date(Date.now() - 16 * 60_000) } });
    await reconcileAutoPayouts();
    assert.equal((await wdOf(id))!.status, 'requested');
  });

  it('a payout the provider reports as failed returns to the admin queue; the seller balance never goes up', async () => {
    const { id } = await pendingWithdrawal(900);
    await startAutoPayout(id);
    provider.transferState.set(`tm-wd-${id}`, 'failed');
    await reconcileAutoPayouts();
    assert.equal((await wdOf(id))!.status, 'requested');
    const wal = await getWallet(w.seller.id);
    assert.equal(wal.pendingETB, 900);
    assert.equal(wal.availableETB, 0);
  });

  it('wallet counts a processing payout as already taken (no double spend)', async () => {
    const { id } = await pendingWithdrawal(900);
    await startAutoPayout(id);
    const wal = await getWallet(w.seller.id);
    assert.equal(wal.pendingETB, 900);
    assert.equal(wal.availableETB, 0);
  });

  const approval = (body: object, secret = 'approval-unit-test') => {
    const rawBody = JSON.stringify(body);
    return call(webhookRoutes, 'POST', '/chapa-transfer-approval', { rawBody, headers: { 'chapa-signature': createHmac('sha256', secret).update(rawBody).digest('hex') } });
  };

  it('server approval: approves only our own processing payout with the exact amount and account; rejects everything else', async () => {
    const { id } = await pendingWithdrawal(900);
    await startAutoPayout(id);
    const ref = `tm-wd-${id}`;
    assert.equal((await approval({ reference: ref, amount: 900, account_number: '0911223344' })).status, 200);
    assert.equal((await approval({ reference: ref, amount: 901, account_number: '0911223344' })).status, 400, 'wrong amount');
    assert.equal((await approval({ reference: ref, amount: 900, account_number: '0999999999' })).status, 400, 'wrong account');
    assert.equal((await approval({ reference: 'tm-wd-ffffffffffffffffffffffff', amount: 900, account_number: '0911223344' })).status, 400, 'unknown reference');
    assert.equal((await approval({ reference: 'someone-elses-transfer', amount: 5, account_number: '1' })).status, 400, 'a transfer we did not start');
    assert.equal((await approval({ reference: ref, amount: 900, account_number: '0911223344' }, 'wrong-secret')).status, 401, 'bad signature');
    await Withdrawal.updateOne({ _id: id }, { $set: { status: 'requested' } });
    assert.equal((await approval({ reference: ref, amount: 900, account_number: '0911223344' })).status, 400, 'no longer processing');
  });

  it('the sweeper itself reconciles (runSweep follows up processing payouts)', async () => {
    const { id } = await pendingWithdrawal(900);
    await startAutoPayout(id);
    provider.transferState.set(`tm-wd-${id}`, 'success');
    await runSweep();
    assert.equal((await wdOf(id))!.status, 'paid');
  });
});

describe('automatic buyer refunds', () => {
  async function disputedOrder(price = 10_000) {
    const listingId = await makeListing(w.seller.id, price, `C${price}${Math.random().toString(36).slice(2, 6)}`);
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    const o = await EscrowOrder.findById(r.body.order._id).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    return String(o!._id);
  }
  const orderOf = (id: string) => EscrowOrder.findById(id).lean();
  const settle = () => new Promise((r) => setTimeout(r, 40));

  it('a refund decision sends one provider refund for the full amount paid, then tracks it to "refunded"', async () => {
    const id = await disputedOrder(10_000);
    await refundOrder(id, w.admin.id);
    await settle();
    assert.equal(provider.refunds.length, 1);
    assert.equal(provider.refunds[0].amount, 10_500, 'price + buyer fee, exactly what the buyer paid');
    assert.equal(provider.refunds[0].reference, `tm-rf-${id}`);
    assert.equal((await orderOf(id))!.refund?.status, 'queued');

    await startAutoRefund(id); // a second trigger (retry, second server) sends nothing
    assert.equal(provider.refunds.length, 1);

    await runSweep();
    assert.equal((await orderOf(id))!.refund?.status, 'queued', 'provider still processing');
    provider.refundState.set('RF-1', 'refunded');
    await runSweep();
    assert.equal((await orderOf(id))!.refund?.status, 'refunded');
  });

  it('a refused or unclear provider answer becomes "manual" with an alert and is never retried automatically', async () => {
    const a = await disputedOrder(2_000);
    provider.refundMode = 'reject';
    await refundOrder(a, w.admin.id);
    await settle();
    assert.equal((await orderOf(a))!.refund?.status, 'manual');
    assert.ok(sentLog.some((m) => m.channel === 'telegram' && /Refund for order/.test(m.text)));

    provider.refundMode = 'unknown';
    const b = await disputedOrder(3_000);
    await refundOrder(b, w.admin.id);
    await settle();
    assert.equal((await orderOf(b))!.refund?.status, 'manual');
    assert.equal(provider.refunds.length, 0);
    provider.refundMode = 'ok';
    await runSweep();
    await startAutoRefund(b);
    assert.equal(provider.refunds.length, 0, 'no blind second attempt');
  });

  it('a refund the provider reverses is flagged for a person (the buyer has not been paid)', async () => {
    const id = await disputedOrder(1_000);
    await refundOrder(id, w.admin.id);
    await settle();
    provider.refundState.set('RF-1', 'reversed');
    await runSweep();
    assert.equal((await orderOf(id))!.refund?.status, 'reversed');
    assert.ok(sentLog.some((m) => /reversed by the provider/.test(m.text)));
  });

  it('with automatic refunds off, nothing is sent (the decision is still recorded)', async () => {
    cfg.refunds.auto = false;
    const id = await disputedOrder(1_000);
    await refundOrder(id, w.admin.id);
    await settle();
    assert.equal(provider.refunds.length, 0);
    assert.equal((await orderOf(id))!.status, 'REFUNDED');
    assert.equal((await orderOf(id))!.refund, undefined);
  });
});
