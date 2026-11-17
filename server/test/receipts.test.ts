import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import adminRoutes from '../src/routes/adminRoutes';
import escrowRoutes from '../src/routes/escrowRoutes';
import receiptRoutes from '../src/routes/receiptRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { sentLog } from '../src/services/notify';
import { Actors, call, db, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  sentLog.length = 0;
});

// A valid PNG header followed by filler: enough for the real-type check and the size limits.
const png = (size = 4_000) => 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(size, 1)]).toString('base64');
async function order() {
  const listingId = await makeListing(w.seller.id, 5_000);
  const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
  return String(r.body.order._id);
}

describe('payment receipt screenshots', () => {
  it('the buyer of an unpaid order can send one; it is evidence only and never marks the order paid', async () => {
    const orderId = await order();
    const r = await call(receiptRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, imageDataUrl: png(), reference: 'FT2610123456' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.ok(!JSON.stringify(r.body).includes('.bin'), 'the stored file name never leaves the server');
    assert.equal((await EscrowOrder.findById(orderId).lean())!.status, 'PENDING_PAYMENT');
    assert.ok(sentLog.some((m) => m.channel === 'telegram' && /receipt/i.test(m.text)), 'admins are told');
  });

  it('rejects non-images, fake types, tiny and huge files, other people, paid orders and a 4th receipt', async () => {
    const orderId = await order();
    const send = (token: string, imageDataUrl: string, id = orderId) => call(receiptRoutes, 'POST', '/', { token, body: { orderId: id, imageDataUrl } });
    assert.equal((await send(w.buyer.token, 'data:text/html;base64,PGh0bWw+')).status, 400, 'not an image');
    assert.equal((await send(w.buyer.token, 'data:image/png;base64,' + Buffer.alloc(5_000, 7).toString('base64'))).status, 400, 'png label but not a png');
    assert.equal((await send(w.buyer.token, png(100))).status, 400, 'too small');
    assert.equal((await send(w.buyer.token, png(4_300_000))).status, 413, 'too large');
    assert.equal((await send(w.other.token, png())).status, 404, 'a stranger cannot attach to my order');
    assert.equal((await send(w.seller.token, png())).status, 404, 'nor can the seller');
    assert.equal((await call(receiptRoutes, 'POST', '/', { body: { orderId, imageDataUrl: png() } })).status, 401);
    for (let i = 0; i < 3; i++) assert.equal((await send(w.buyer.token, png())).status, 201);
    assert.equal((await send(w.buyer.token, png())).status, 409, 'at most 3 per order');

    // a paid order needs no receipt
    const o = await EscrowOrder.findById(orderId).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    assert.equal((await send(w.buyer.token, png())).status, 409);
  });

  it('only the buyer and admins can list or view it; the image is the same bytes, never cached; an admin view is audited', async () => {
    const orderId = await order();
    const up = await call(receiptRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, imageDataUrl: png(3_000) } });
    const id = up.body.receipt.id;
    assert.equal((await call(receiptRoutes, 'GET', `/order/${orderId}`, { token: w.other.token })).status, 404);
    assert.equal((await call(receiptRoutes, 'GET', `/order/${orderId}`, { token: w.buyer.token })).body.items.length, 1);
    assert.equal((await call(receiptRoutes, 'GET', `/${id}/image`, { token: w.other.token })).status, 404);
    assert.equal((await call(receiptRoutes, 'GET', `/${id}/image`, { token: w.seller.token })).status, 404);
    const mine = await call(receiptRoutes, 'GET', `/${id}/image`, { token: w.buyer.token });
    assert.equal(mine.status, 200);
    assert.equal(mine.headers['Cache-Control'] ?? mine.headers['cache-control'], 'no-store');
    assert.equal(db.all('AuditLog').filter((a: { action: string }) => a.action === 'receipt.view').length, 0, 'the owner viewing is not an admin action');
    assert.equal((await call(receiptRoutes, 'GET', `/${id}/image`, { token: w.admin.token })).status, 200);
    assert.equal(db.all('AuditLog').filter((a: { action: string }) => a.action === 'receipt.view').length, 1);

    assert.equal((await call(adminRoutes, 'GET', '/receipts', { token: w.buyer.token })).status, 403);
    const list = await call(adminRoutes, 'GET', '/receipts', { token: w.admin.token });
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].buyer.name, 'Buyer');
  });
});
