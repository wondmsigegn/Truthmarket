/**
 * REAL MongoDB integration tests (no test doubles). Run only in CI or locally against a throw-away database:
 *   MONGODB_URI=mongodb://127.0.0.1:27017/tm_ci npm run test:integration
 * They check what the fake database in the unit tests cannot: that the indexes really build and that the database itself
 * refuses duplicate ledger rows and lets exactly one of many parallel state changes win.
 * They never touch Chapa, SMS or Telegram.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { LedgerEntry } from '../../src/models/LedgerEntry';
import { EscrowOrder } from '../../src/models/EscrowOrder';
import '../../src/models/User';
import '../../src/models/Listing';
import '../../src/models/Withdrawal';
import '../../src/models/PayoutEntry';
import '../../src/models/Dispute';
import '../../src/models/Report';
import '../../src/models/Review';

const uri = process.env.MONGODB_URI;
if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) throw new Error('Set MONGODB_URI to a throw-away MongoDB database to run the integration tests');
if (!/tm_ci|test|localhost|127\.0\.0\.1/.test(uri)) throw new Error('Refusing to run: MONGODB_URI does not look like a test database');

describe('MongoDB (real)', () => {
  before(async () => {
    await mongoose.connect(uri);
    await mongoose.connection.dropDatabase();
    for (const m of Object.values(mongoose.models)) await m.createIndexes();
  });
  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('builds every declared index without error', async () => {
    const names = Object.keys(mongoose.models);
    assert.ok(names.length >= 8, `models loaded: ${names.join(', ')}`);
    for (const n of names) {
      const idx = await mongoose.models[n].collection.indexes();
      assert.ok(idx.length >= 1, `${n} has indexes`);
    }
  });

  it('the database refuses a second ledger row for the same order and type', async () => {
    const order = new mongoose.Types.ObjectId();
    await LedgerEntry.collection.insertOne({ order, type: 'seller_release', amountETB: 900 });
    await assert.rejects(() => LedgerEntry.collection.insertOne({ order, type: 'seller_release', amountETB: 900 }), (e: { code?: number }) => e.code === 11000);
    assert.equal(await LedgerEntry.collection.countDocuments({ order }), 1);
  });

  it('a payment reference (txRef) can exist only once', async () => {
    await EscrowOrder.collection.insertOne({ txRef: 'TM-DUP-1', status: 'PENDING_PAYMENT' });
    await assert.rejects(() => EscrowOrder.collection.insertOne({ txRef: 'TM-DUP-1', status: 'PENDING_PAYMENT' }), (e: { code?: number }) => e.code === 11000);
  });

  it('of 25 parallel releases of one order exactly one wins', async () => {
    const { insertedId } = await EscrowOrder.collection.insertOne({ txRef: 'TM-RACE-1', status: 'TRANSFERRED' });
    const results = await Promise.all(
      Array.from({ length: 25 }, () => EscrowOrder.collection.updateOne({ _id: insertedId, status: 'TRANSFERRED' }, { $set: { status: 'COMPLETED' } })),
    );
    assert.equal(results.filter((r) => r.modifiedCount === 1).length, 1);
  });
});
