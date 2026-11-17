import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import listingRoutes from '../src/routes/listingRoutes';
import { Listing } from '../src/models/Listing';
import { computeBreakdown, grossBoundsFromBuyerTotal, grossForNet } from '../src/services/money';
import { Actors, call, freshWorld, makeListing } from './helpers';

let w: Actors;
beforeEach(async () => { w = await freshWorld(); });

describe('9% seller commission + 9% buyer fee', () => {
  it('the arithmetic: 10,000 listed -> buyer pays 10,900, seller gets 9,100, revenue 1,800 (nothing created or lost)', () => {
    const b = computeBreakdown(10_000, 0.09, 0.09);
    assert.deepEqual([b.buyerTotalETB, b.sellerNetETB, b.revenueETB], [10_900, 9_100, 1_800]);
    assert.equal(b.buyerTotalETB, b.sellerNetETB + b.revenueETB);
  });
  it('small sales keep the flat 100 ETB buyer fee; the seller side uses the normal rate', () => {
    const b = computeBreakdown(150, 0.09, 0.09);
    assert.deepEqual([b.buyerFeeETB, b.buyerFeeFlat, b.buyerTotalETB], [100, true, 250]);
    assert.equal(computeBreakdown(999, 0.09, 0.09).buyerFeeETB, 100);
    assert.equal(computeBreakdown(1_000, 0.09, 0.09).buyerFeeETB, 90);
  });
  it('the shipped defaults are 9% and 9%', () => {
    const cfg = readFileSync(join(__dirname, '../src/config.ts'), 'utf8');
    assert.ok(cfg.includes("rate('COMMISSION_RATE', 0.09)") && cfg.includes("rate('BUYER_FEE_RATE', 0.09)"));
  });
});

describe('the seller types what they RECEIVE', () => {
  it('grossForNet gives the smallest listed price that leaves exactly that after the commission, for many amounts and rates', () => {
    for (const rate of [0, 0.05, 0.09, 0.1, 0.2]) {
      for (let net = 100; net < 5_000; net += 37) {
        const p = grossForNet(net, rate);
        assert.ok(computeBreakdown(p, rate, 0).sellerNetETB >= net, `${net}@${rate}`);
        assert.ok(p === net || computeBreakdown(p - 1, rate, 0).sellerNetETB < net, `smallest ${net}@${rate}`);
      }
    }
    assert.equal(grossForNet(9_100, 0.09), 10_000);
  });
  it('price filters work on the all-in price a visitor sees', () => {
    const rates = { sellerCommissionRate: 0.09, buyerFeeRate: 0.09 };
    for (const [min, max] of [[1_000, 5_000], [250, 10_900], [50, 300]]) {
      const { gte, lte } = grossBoundsFromBuyerTotal(rates, { min, max });
      assert.ok(computeBreakdown(gte!, 0.09, 0.09).buyerTotalETB >= min);
      assert.ok(gte === 1 || computeBreakdown(gte! - 1, 0.09, 0.09).buyerTotalETB < min);
      assert.ok(computeBreakdown(lte!, 0.09, 0.09).buyerTotalETB <= max);
      assert.ok(computeBreakdown(lte! + 1, 0.09, 0.09).buyerTotalETB > max);
    }
  });
});

describe('nobody but an administrator can see the fee or the commission', () => {
  const body = { platform: 'telegram', title: 'Sheger Daily', handle: 'shegerdaily', category: 'news', subscribers: 1000, avgViews: 300, engagementRate: 5, priceETB: 9_000, transferMethods: ['admin_rights'] };

  it('creating a listing: the seller sets 9,000 and sees 9,000; the stored price is derived; visitors see the all-in price', async () => {
    const created = await call(listingRoutes, 'POST', '/', { token: w.seller.token, body });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.listing.priceETB, 9_000, 'the seller sees the amount they will receive');
    assert.equal('sellerNetETB' in created.body.listing, false);
    const stored = (await Listing.findById(created.body.listing._id).lean())!;
    assert.equal(stored.priceETB, 10_000); // 9,000 after the 10% pinned in tests
    assert.equal(stored.sellerNetETB, 9_000);
    await Listing.updateOne({ _id: stored._id }, { $set: { status: 'active' } });
    const id = String(stored._id);

    const asBuyer = (await call(listingRoutes, 'GET', `/${id}`, { token: w.buyer.token })).body.listing;
    assert.equal(asBuyer.priceETB, 10_500);
    const asVisitor = (await call(listingRoutes, 'GET', `/${id}`, {})).body.listing;
    assert.equal(asVisitor.priceETB, 10_500);
    const asSeller = (await call(listingRoutes, 'GET', `/${id}`, { token: w.seller.token })).body.listing;
    assert.equal(asSeller.priceETB, 9_000);
    const asAdmin = (await call(listingRoutes, 'GET', `/${id}`, { token: w.admin.token })).body.listing;
    assert.deepEqual([asAdmin.priceETB, asAdmin.buyerPriceETB, asAdmin.sellerNetETB], [10_000, 10_500, 9_000]);

    for (const [who, text] of [['buyer', JSON.stringify(asBuyer)], ['visitor', JSON.stringify(asVisitor)], ['seller', JSON.stringify(asSeller)]]) {
      for (const leak of ['sellerNetETB', 'buyerPriceETB', 'buyerFee', 'ommission', '10000', '"rate']) assert.equal(text.includes(leak), false, `${who} must not see ${leak}`);
    }
  });

  it('the listing list obeys the same rules, including the price filter on the visible price', async () => {
    const id = await makeListing(w.seller.id, 10_000);
    const list = (token?: string, q = '') => call(listingRoutes, 'GET', `/${q}`, { token });
    assert.equal((await list(w.buyer.token)).body.items[0].priceETB, 10_500);
    assert.equal((await list(w.seller.token)).body.items[0].priceETB, 9_000);
    assert.equal((await list(w.admin.token)).body.items[0].priceETB, 10_000);
    const inRange = await call(listingRoutes, 'GET', '/?minPrice=10500&maxPrice=10500');
    assert.equal(inRange.body.items.length, 1, 'a buyer filtering by the price they see finds it');
    const tooLow = await call(listingRoutes, 'GET', '/?maxPrice=10499');
    assert.equal(tooLow.body.items.length, 0);
    void id;
  });

  it('/api/config sends no rates, fees or commission to browsers', () => {
    const src = readFileSync(join(__dirname, '../src/server.ts'), 'utf8');
    const cfg = src.slice(src.indexOf("app.get('/api/config'"), src.indexOf("app.use('/api/auth'"));
    for (const leak of ['commissionRate', 'buyerFeeRate', 'sellerCommissionRate', 'smallSale']) assert.equal(cfg.includes(leak), false, leak);
  });

  it('the assistant is told never to state a percentage or to claim there are no fees', () => {
    const src = readFileSync(join(__dirname, '../src/controllers/assistantController.ts'), 'utf8');
    assert.ok(/must not state any percentage/.test(src) && /never claim that there are no fees/.test(src));
    assert.equal(/commission|buyerFeeRate|sellerCommissionRate/.test(src.replace(/must not state[^`]*/, '')), false);
  });
});
