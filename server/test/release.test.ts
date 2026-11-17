import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import escrowRoutes from '../src/routes/escrowRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { config } from '../src/config';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Report } from '../src/models/Report';
import { User } from '../src/models/User';
import { runSweep } from '../src/services/escrowService';
import { Actors, call, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  config.autoRelease.mode = 'safe';
});

/** A paid order whose seller reported the handover (with or without a note) and whose inspection window has just ended. */
async function dueOrder(price = 10_000, note: string | null = 'Gave the admin rights and the login on the phone.') {
  const listingId = await makeListing(w.seller.id, price, `Channel ${Math.random().toString(36).slice(2, 7)}`);
  const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
  const o = (await EscrowOrder.findById(r.body.order._id).lean())!;
  provider.pay(o.txRef);
  const { rawBody, headers } = signedWebhook(o.txRef);
  await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
  const t = await call(escrowRoutes, 'POST', `/${o._id}/markTransferred`, { token: w.seller.token, body: note ? { handoverNote: note } : {} });
  if (note) assert.equal(t.status, 200, JSON.stringify(t.body));
  else assert.equal(t.status, 400, 'a seller cannot report a handover without a note');
  if (!note) {
    // an old order or an admin-reported handover has no note
    await EscrowOrder.updateOne({ _id: o._id }, { $set: { status: 'TRANSFERRED', transferredAt: new Date() } });
  }
  await EscrowOrder.updateOne({ _id: o._id }, { $set: { inspectionEndsAt: new Date(Date.now() - 1000) } });
  return { id: String(o._id), listingId };
}
const status = async (id: string) => (await EscrowOrder.findById(id).lean())!;

describe('release after the inspection window needs more than elapsed time', () => {
  it('a seller must describe the handover (10+ characters)', async () => {
    const listingId = await makeListing(w.seller.id, 5000, 'NoteCheck');
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    const o = (await EscrowOrder.findById(r.body.order._id).lean())!;
    provider.pay(o.txRef);
    const { rawBody, headers } = signedWebhook(o.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    assert.equal((await call(escrowRoutes, 'POST', `/${o._id}/markTransferred`, { token: w.seller.token, body: { handoverNote: 'ok' } })).status, 400);
    assert.equal((await status(String(o._id))).status, 'FUNDS_HELD_IN_ESCROW');
  });

  it('first sale of a seller: money stays held and an admin is asked to decide', async () => {
    const { id } = await dueOrder();
    await runSweep();
    const o = await status(id);
    assert.equal(o.status, 'TRANSFERRED');
    assert.ok(o.adminReviewAt);
    assert.match(String(o.adminReviewReason), /First sale/);
    await runSweep(); // repeating does not re-queue or release
    assert.equal((await status(id)).status, 'TRANSFERRED');
  });

  it('a trusted seller (one completed sale), note on file, small amount: released automatically', async () => {
    await User.updateOne({ _id: w.seller.id }, { $set: { completedSales: 1 } });
    const { id } = await dueOrder();
    await runSweep();
    const o = await status(id);
    assert.equal(o.status, 'COMPLETED');
    assert.equal(o.autoReleased, true);
  });

  it('amount above the automatic limit goes to an admin even for a trusted seller', async () => {
    await User.updateOne({ _id: w.seller.id }, { $set: { completedSales: 5 } });
    (config.autoRelease as { maxETB: number }).maxETB = 20000;
    const { id } = await dueOrder(21000);
    await runSweep();
    const o = await status(id);
    assert.equal(o.status, 'TRANSFERRED');
    assert.match(String(o.adminReviewReason), /above the automatic limit/);
    (config.autoRelease as { maxETB: number }).maxETB = 0;
  });

  it('the internal review reason is shown to admins only', async () => {
    const { orderView } = await import('../src/services/orderView');
    const o = { seller: 's1', buyer: 'b1', priceETB: 1000, adminReviewAt: new Date(), adminReviewReason: 'First sale of this seller' };
    assert.equal('adminReviewReason' in orderView(o, { id: 'b1', role: 'user' }), false);
    assert.equal('adminReviewReason' in orderView(o, { id: 's1', role: 'user' }), false);
    assert.equal('adminReviewReason' in orderView(o, { id: 'a', role: 'admin' }), true);
  });

  it('an open report on the listing blocks automatic release', async () => {
    await User.updateOne({ _id: w.seller.id }, { $set: { completedSales: 5 } });
    const { id, listingId } = await dueOrder();
    await Report.create({ listing: listingId, reporter: w.buyer.id, reason: 'scam', status: 'open' });
    await runSweep();
    assert.match(String((await status(id)).adminReviewReason), /open report/);
  });

  it('no handover note on file (admin-reported or old order): an admin decides', async () => {
    await User.updateOne({ _id: w.seller.id }, { $set: { completedSales: 5 } });
    const { id } = await dueOrder(10_000, null);
    await runSweep();
    assert.match(String((await status(id)).adminReviewReason), /no handover note/);
  });

  it('AUTO_RELEASE=off sends every order to an admin', async () => {
    await User.updateOne({ _id: w.seller.id }, { $set: { completedSales: 5 } });
    config.autoRelease.mode = 'off';
    const { id } = await dueOrder();
    await runSweep();
    assert.equal((await status(id)).status, 'TRANSFERRED');
  });

  it('an admin can release a parked order, and only an admin (the seller cannot)', async () => {
    const { id } = await dueOrder();
    await runSweep();
    assert.equal((await call(escrowRoutes, 'POST', `/${id}/confirmReceipt`, { token: w.seller.token })).status, 403);
    const r = await call(escrowRoutes, 'POST', `/${id}/confirmReceipt`, { token: w.admin.token });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await status(id)).status, 'COMPLETED');
  });
});
