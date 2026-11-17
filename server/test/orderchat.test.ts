import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import chatRoutes from '../src/routes/orderChatRoutes';
import escrowRoutes from '../src/routes/escrowRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Actors, call, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => { w = await freshWorld(); provider.reset(); });

async function order(pay: boolean) {
  const listingId = await makeListing(w.seller.id, 5_000);
  const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
  const id = String(r.body.order._id);
  if (pay) {
    const o = await EscrowOrder.findById(id).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
  }
  return id;
}

describe('order conversation', () => {
  it('is closed until the payment is confirmed, then buyer and seller can talk; strangers see nothing', async () => {
    const id = await order(false);
    assert.equal((await call(chatRoutes, 'POST', `/${id}/chat`, { token: w.buyer.token, body: { text: 'hi' } })).status, 409);
    const paid = await order(true);
    const a = await call(chatRoutes, 'POST', `/${paid}/chat`, { token: w.buyer.token, body: { text: 'Hello, when can you transfer?' } });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    assert.equal(a.body.message.from, 'buyer');
    assert.equal((await call(chatRoutes, 'POST', `/${paid}/chat`, { token: w.seller.token, body: { text: 'Now.' } })).body.message.from, 'seller');
    const mineBuyer = await call(chatRoutes, 'GET', `/${paid}/chat`, { token: w.buyer.token });
    assert.equal(mineBuyer.body.items.length, 2);
    assert.deepEqual(mineBuyer.body.items.map((m: { mine: boolean }) => m.mine), [true, false]);
    assert.equal(mineBuyer.body.canWrite, true);
    assert.equal((await call(chatRoutes, 'GET', `/${paid}/chat`, { token: w.other.token })).status, 404);
    assert.equal((await call(chatRoutes, 'POST', `/${paid}/chat`, { token: w.other.token, body: { text: 'x' } })).status, 404);
    assert.equal((await call(chatRoutes, 'GET', `/${paid}/chat`, {})).status, 401);
  });

  it('validates the text, and support may read always but write only inside a dispute', async () => {
    const id = await order(true);
    const post = (token: string, text: unknown) => call(chatRoutes, 'POST', `/${id}/chat`, { token, body: { text } });
    assert.equal((await post(w.buyer.token, '   ')).status, 400);
    assert.equal((await post(w.buyer.token, 'a'.repeat(1001))).status, 400);
    assert.equal((await post(w.admin.token, 'hello')).status, 403, 'support cannot write outside a dispute');
    assert.equal((await call(chatRoutes, 'GET', `/${id}/chat`, { token: w.admin.token })).status, 200);
    await EscrowOrder.updateOne({ _id: id }, { $set: { status: 'DISPUTED' } });
    assert.equal((await post(w.admin.token, 'Support here')).body.message.from, 'support');
    await EscrowOrder.updateOne({ _id: id }, { $set: { status: 'COMPLETED' } });
    assert.equal((await post(w.buyer.token, 'late')).status, 409, 'closed after the deal ends');
    const log = await call(chatRoutes, 'GET', `/${id}/chat`, { token: w.seller.token });
    assert.equal(log.body.canWrite, false);
    assert.equal(log.body.items.length, 1, 'the record stays readable');
  });
});

import { findOffPlatform } from '../src/utils/offPlatform';
describe('off-platform guard', () => {
  it('blocks contact details and account numbers but not normal talk or prices', async () => {
    for (const bad of ['call 0987811955', 'ደውሉ +251 98 781 1955', 'send to 1000123456789 CBE', 'https://t.me/x', 'telegram @fastseller', 'me at name(at)gmail(dot)com', 'visit scam-site.com', '0 9 8 7 8 1 1 9 5 5', '０９８７８１１９５５'])
      assert.ok(findOffPlatform(bad), bad);
    for (const ok of ['Hello, I will transfer the account now', 'The price is 5000 ETB, fine?', 'Please check the email on the account page', 'አካውንቱን አሁን አስተላልፋለሁ'])
      assert.equal(findOffPlatform(ok), null, ok);
    const id = await order(true);
    const r = await call(chatRoutes, 'POST', `/${id}/chat`, { token: w.seller.token, body: { text: 'pay me on 0911223344 instead' } });
    assert.equal(r.status, 422);
    assert.equal((await call(chatRoutes, 'GET', `/${id}/chat`, { token: w.buyer.token })).body.items.length, 0, 'nothing was stored');
  });
});
