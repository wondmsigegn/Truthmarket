import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { Listing } from '../src/models/Listing';
import favoriteRoutes from '../src/routes/favoriteRoutes';
import listingRoutes from '../src/routes/listingRoutes';
import { Actors, call, db, freshWorld, makeListing } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
});

const flush = () => new Promise((r) => setImmediate(r));
const stats = (token?: string) => call(listingRoutes, 'GET', '/mine/stats', { token });

describe('seller analytics: a seller sees only their own numbers', () => {
  it('needs a login', async () => {
    const r = await stats();
    assert.equal(r.status, 401);
  });

  it('lists only the signed-in seller\'s own listings', async () => {
    const mine = await makeListing(w.seller.id, 1_000, 'My Channel');
    const theirs = await makeListing(w.other.id, 2_000, 'Their Channel');
    const a = await stats(w.seller.token);
    assert.equal(a.status, 200);
    assert.deepEqual(a.body.items.map((i: { id: string }) => i.id), [mine]);
    assert.ok(!JSON.stringify(a.body).includes(theirs), 'another seller\'s listing id must never appear');
    const b = await stats(w.other.token);
    assert.deepEqual(b.body.items.map((i: { id: string }) => i.id), [theirs]);
    const none = await stats(w.buyer.token);
    assert.deepEqual(none.body.items, []);
    assert.equal(none.body.totals.listings, 0);
  });

  it('saves are a count only: who saved is never in the answer', async () => {
    const id = await makeListing(w.seller.id, 1_000, 'Saved Channel');
    assert.equal((await call(favoriteRoutes, 'PUT', `/${id}`, { token: w.buyer.token })).status, 200);
    assert.equal((await call(favoriteRoutes, 'PUT', `/${id}`, { token: w.other.token })).status, 200);
    await call(favoriteRoutes, 'PUT', `/${id}`, { token: w.buyer.token }); // saving twice does not count twice
    const r = await stats(w.seller.token);
    assert.equal(r.body.items[0].favorites, 2);
    assert.equal(r.body.totals.favorites, 2);
    const raw = JSON.stringify(r.body);
    for (const secret of [w.buyer.id, w.other.id, 'buyer@t.local', 'other@t.local', '0911000002', '0911000003']) {
      assert.ok(!raw.includes(secret), 'stats must not reveal who saved: ' + secret);
    }
  });

  it('counts a sale only when sold, and shows what the seller receives', async () => {
    const sold = await makeListing(w.seller.id, 5_500, 'Sold One');
    const live = await makeListing(w.seller.id, 3_300, 'Live One');
    await Listing.updateOne({ _id: sold }, { $set: { status: 'sold', sellerNetETB: 5_000 } });
    await Listing.updateOne({ _id: live }, { $set: { sellerNetETB: 3_000 } });
    const r = await stats(w.seller.token);
    assert.equal(r.body.totals.sold, 1);
    assert.equal(r.body.totals.earnedETB, 5_000, 'only the sold listing counts, and at the seller\'s own amount');
    assert.equal(r.body.totals.listings, 2);
  });
});

describe('seller analytics: views', () => {
  it('a visitor counts once; the owner and admins do not count', async () => {
    const id = await makeListing(w.seller.id, 1_000, 'Viewed Channel');
    await call(listingRoutes, 'GET', `/${id}`, { token: w.seller.token });
    await call(listingRoutes, 'GET', `/${id}`, { token: w.admin.token });
    await flush();
    assert.equal((await stats(w.seller.token)).body.totals.views, 0, 'owner and admin visits are not counted');
    await call(listingRoutes, 'GET', `/${id}`, { token: w.buyer.token });
    await flush();
    assert.equal((await stats(w.seller.token)).body.totals.views, 1);
    await call(listingRoutes, 'GET', `/${id}`, { token: w.buyer.token });
    await flush();
    assert.equal((await stats(w.seller.token)).body.totals.views, 1, 'a refresh within the hour is not a new view');
  });

  it('a listing that is not live is not visible to strangers and is not counted', async () => {
    const id = await makeListing(w.seller.id, 1_000, 'Waiting Channel');
    await Listing.updateOne({ _id: id }, { $set: { status: 'pending' } });
    const r = await call(listingRoutes, 'GET', `/${id}`, { token: w.other.token });
    assert.equal(r.status, 404);
    await flush();
    assert.equal((await stats(w.seller.token)).body.totals.views, 0);
    assert.equal(db.all('Listing').length, 1);
  });
});
