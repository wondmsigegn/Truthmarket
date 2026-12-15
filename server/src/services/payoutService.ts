import { randomBytes, randomInt } from 'crypto';
import { Types, isValidObjectId } from 'mongoose';
import { autoPayoutsOn, config } from '../config';
import { LedgerEntry } from '../models/LedgerEntry';
import { PayoutEntry } from '../models/PayoutEntry';
import { User } from '../models/User';
import { PAYOUT_METHODS, PayoutMethod, WALLET_METHODS, Withdrawal } from '../models/Withdrawal';
import { ApiError } from '../utils/http';
import { isEthiopianMobile, normalizePhone } from '../utils/phone';
import { runAtomic } from './atomic';
import { decryptText, encryptText, hashOtp, safeEqualHex } from './kycCrypto';
import { audit } from './audit';
import { assertSellerVerified } from './kycService';
import { initiateTransfer, resolveBankCode, verifyTransfer } from './chapa';
import { sendTelegramToAdmins } from './notify';
import { sendSms } from './sms';
import { sendPrivateText } from './telegramBot';

export interface Wallet {
  /** Seller share of paid orders that is still inside the buyer's inspection window. */
  lockedETB: number;
  /** Seller share that has been released (order completed). */
  releasedETB: number;
  /** Asked for and waiting for an admin to pay. */
  pendingETB: number;
  /** Already paid out. */
  paidETB: number;
  /** What can be withdrawn right now. */
  availableETB: number;
  minWithdrawalETB: number;
}

const sum = (rows: { _id: unknown; total: number }[], id: unknown) => rows.find((r) => r._id === id)?.total ?? 0;

/** The balance is always computed from the ledger and the withdrawal list, so it cannot drift. */
export async function getWallet(userId: string): Promise<Wallet> {
  const uid = new Types.ObjectId(userId);
  const [sales, withdrawals] = await Promise.all([
    LedgerEntry.aggregate<{ _id: string; total: number }>([
      { $match: { seller: uid, $or: [{ type: 'seller_release' }, { type: 'seller_escrow', status: 'locked' }] } },
      { $group: { _id: '$type', total: { $sum: '$amountETB' } } },
    ]),
    Withdrawal.aggregate<{ _id: string; total: number }>([
      { $match: { user: uid, status: { $in: ['requested', 'processing', 'paid'] } } },
      { $group: { _id: '$status', total: { $sum: '$amountETB' } } },
    ]),
  ]);
  const releasedETB = sum(sales, 'seller_release');
  const pendingETB = sum(withdrawals, 'requested') + sum(withdrawals, 'processing');
  const paidETB = sum(withdrawals, 'paid');
  return {
    lockedETB: sum(sales, 'seller_escrow'),
    releasedETB,
    pendingETB,
    paidETB,
    availableETB: Math.max(0, releasedETB - pendingETB - paidETB),
    minWithdrawalETB: config.payout.minETB,
  };
}

// ------------------------------------------------------------------ one-time code

const otpInput = (code: string) => `withdraw:${code}`; // keeps these codes apart from the identity-check codes

interface OtpUser {
  phone: string;
  payoutOtp?: { hash?: string; salt?: string; expiresAt?: Date; attempts?: number; lastSentAt?: Date };
}

/** Sends a 6 digit code to the ACCOUNT phone, which assertSellerVerified has just proved equals the phone linked to the National ID. */
export async function sendWithdrawalCode(userId: string): Promise<{ expiresAt: Date; resendAt: Date }> {
  await assertSellerVerified(userId);
  const u = (await User.findById(userId).select('phone +payoutOtp').lean()) as OtpUser | null;
  if (!u) throw new ApiError(401, 'Please log in to continue');

  const t = Date.now();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const salt = randomBytes(16).toString('hex');
  const expiresAt = new Date(t + config.payout.otpTtlMs);

  // Guarded by lastSentAt so two simultaneous requests cannot both pass the cooldown.
  const claimed = await User.findOneAndUpdate(
    { _id: userId, $or: [{ 'payoutOtp.lastSentAt': { $exists: false } }, { 'payoutOtp.lastSentAt': { $lte: new Date(t - config.payout.otpResendMs) } }] },
    { $set: { payoutOtp: { hash: hashOtp(userId, salt, otpInput(code)), salt, expiresAt, attempts: 0, lastSentAt: new Date(t) } } },
  );
  if (!claimed) throw new ApiError(429, 'A code was just sent. Wait a minute before asking for another.');

  try {
    const msg = `Truth Market code: ${code} (5 min). Do not share.`;
    // Telegram first (free, works while SMS credit is unavailable); SMS is the fallback.
    if (!(await sendPrivateText(userId, msg))) await sendSms(u.phone, msg);
  } catch (e) {
    await User.updateOne({ _id: userId }, { $unset: { payoutOtp: '' } });
    throw e;
  }
  return { expiresAt, resendAt: new Date(t + config.payout.otpResendMs) };
}

/** Counts the try first (atomically), checks the code, then burns it so it works once. */
async function consumeWithdrawalCode(userId: string, code: string): Promise<void> {
  const u = (await User.findOneAndUpdate(
    { _id: userId, 'payoutOtp.attempts': { $lt: config.payout.otpMaxAttempts } },
    { $inc: { 'payoutOtp.attempts': 1 } },
    { returnDocument: 'after' },
  ).select('+payoutOtp')) as OtpUser | null;
  if (!u?.payoutOtp?.hash || !u.payoutOtp.salt || !u.payoutOtp.expiresAt) {
    throw new ApiError(409, 'Ask for a confirmation code first (it is sent to your verified phone).');
  }
  const otp = u.payoutOtp;
  if (otp.expiresAt!.getTime() < Date.now()) throw new ApiError(410, 'This code has expired. Ask for a new one.');

  if (!safeEqualHex(otp.hash!, hashOtp(userId, otp.salt!, otpInput(code)))) {
    const left = config.payout.otpMaxAttempts - (otp.attempts ?? 0);
    if (left <= 0) {
      await User.updateOne({ _id: userId }, { $unset: { payoutOtp: '' } });
      throw new ApiError(423, 'Too many wrong codes. Ask for a new code.');
    }
    throw new ApiError(400, `That code is not correct. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
  }
  // Burn it. If a parallel request already used it, this matches nothing.
  const burned = await User.findOneAndUpdate({ _id: userId, 'payoutOtp.hash': otp.hash }, { $unset: { payoutOtp: '' } });
  if (!burned) throw new ApiError(409, 'This code was already used. Ask for a new one.');
}

// ------------------------------------------------------------------ withdrawal

export interface WithdrawalInput {
  amountETB: number;
  method: PayoutMethod;
  accountName: string;
  accountNumber: string;
  code: string;
}

/**
 * Every rule for taking money out, in order:
 *  1. National ID check complete AND account phone still equals the ID-linked phone (else blocked / account flagged);
 *  2. the account details are valid for the chosen bank or wallet;
 *  3. a fresh SMS code sent to that verified phone is correct;
 *  4. the amount is within the released balance. A short lock around steps 4-5 stops two parallel requests from spending the same money.
 */
export async function requestWithdrawal(userId: string, input: WithdrawalInput) {
  await assertSellerVerified(userId);

  if (!(PAYOUT_METHODS as readonly string[]).includes(input.method)) throw new ApiError(400, 'Choose a bank or wallet');
  const isWallet = WALLET_METHODS.includes(input.method);
  let account = input.accountNumber.replace(/[\s-]/g, '');
  if (isWallet) {
    account = normalizePhone(account);
    if (!isEthiopianMobile(account)) throw new ApiError(400, 'Enter the Telebirr / CBE Birr phone number (09xxxxxxxx)');
  } else if (!/^\d{6,20}$/.test(account)) {
    throw new ApiError(400, 'Enter the bank account number (digits only)');
  }
  if (!Number.isInteger(input.amountETB) || input.amountETB < config.payout.minETB) {
    throw new ApiError(400, `The smallest withdrawal is ${config.payout.minETB} ETB (whole birr)`);
  }

  await consumeWithdrawalCode(userId, input.code);

  const now = new Date();
  const locked = await User.findOneAndUpdate(
    { _id: userId, $or: [{ payoutLockUntil: { $exists: false } }, { payoutLockUntil: { $lt: now } }] },
    { $set: { payoutLockUntil: new Date(now.getTime() + 15_000) } },
  );
  if (!locked) throw new ApiError(429, 'Another withdrawal is being processed. Try again in a few seconds.');

  try {
    const w = await getWallet(userId);
    if (input.amountETB > w.availableETB) {
      throw new ApiError(409, `You can withdraw up to ${w.availableETB} ETB right now. Money from a sale unlocks after the buyer's inspection window.`);
    }
    // Re-check the identity rule right before the money is committed.
    await assertSellerVerified(userId);
    // A destination this seller has never used before is held (anti-theft): if the account was taken over, the owner has time to notice.
    const fp = hashOtp(userId, 'payout-account', `${input.method}:${account}`);
    const seen = ((await User.findById(userId).select('+payoutAccountsSeen').lean())?.payoutAccountsSeen ?? []) as { fp?: string }[];
    const isNewAccount = !seen.some((s) => s.fp === fp);
    const holdUntil = isNewAccount ? new Date(Date.now() + config.payout.newAccountHoldMs) : undefined;
    // The request and its ledger record are saved together or not at all.
    const doc = await runAtomic(async (session) => {
      const [created] = await Withdrawal.create(
        [{ user: userId, amountETB: input.amountETB, method: input.method, accountName: input.accountName, accountEnc: encryptText(account, userId), accountLast4: account.slice(-4), holdUntil }],
        { session },
      );
      await PayoutEntry.updateOne(
        { withdrawal: created._id, type: 'withdrawal_requested' },
        { $setOnInsert: { withdrawal: created._id, user: userId, type: 'withdrawal_requested', amountETB: created.amountETB } },
        { upsert: true, session },
      );
      return created;
    });
    // Automatic payout (only when switched on and within the limit). Fire-and-forget: the seller's request is already safely saved,
    // and anything that goes wrong leaves it with an administrator.
    if (isNewAccount) {
      await User.updateOne({ _id: userId }, { $push: { payoutAccountsSeen: { fp, at: new Date() } } });
      void sendTelegramToAdmins(`🔒 New payout account: withdrawal ${String(doc._id)} is held until ${holdUntil!.toISOString()}.`).catch(() => undefined);
    }
    if (autoPayoutsOn() && !isNewAccount) void startAutoPayout(String(doc._id)).catch((e) => console.error('Auto payout start failed', (e as Error).message));
    return { id: String(doc._id), amountETB: doc.amountETB, status: doc.status, holdUntil: holdUntil ?? null };
  } finally {
    await User.updateOne({ _id: userId }, { $unset: { payoutLockUntil: '' } });
  }
}

export async function listOwnWithdrawals(userId: string) {
  const rows = await Withdrawal.find({ user: userId }).sort({ createdAt: -1 }).limit(50).lean();
  return rows.map((r) => ({
    id: String(r._id), amountETB: r.amountETB, method: r.method, accountName: r.accountName, accountLast4: r.accountLast4,
    status: r.status, rejectionReason: r.rejectionReason ?? null, paymentReference: r.paymentReference ?? null,
    createdAt: r.createdAt, decidedAt: r.decidedAt ?? null, holdUntil: r.status === 'requested' ? r.holdUntil ?? null : null,
  }));
}

// ------------------------------------------------------------------ admin

export async function adminListWithdrawals(status: 'requested' | 'processing' | 'paid' | 'rejected') {
  const rows = await Withdrawal.find({ status }).select('+accountEnc').sort({ createdAt: 1 }).limit(100).populate('user', 'name phone isVerified kyc.status').lean();
  return rows.map((r) => {
    const u = r.user as unknown as { _id: Types.ObjectId; name: string; phone: string; isVerified?: boolean; kyc?: { status?: string } } | null;
    return {
      id: String(r._id), amountETB: r.amountETB, method: r.method, accountName: r.accountName, accountLast4: r.accountLast4,
      // The full number is shown only to an admin who is about to pay it, and only while it is waiting.
      accountNumber: status === 'requested' && u ? decryptText(r.accountEnc, String(u._id)) : null,
      status: r.status, paymentReference: r.paymentReference ?? null, rejectionReason: r.rejectionReason ?? null, autoNote: r.autoNote ?? null, holdUntil: r.holdUntil ?? null, createdAt: r.createdAt,
      seller: u ? { id: String(u._id), name: u.name, phone: u.phone, verified: !!u.isVerified, kycStatus: u.kyc?.status ?? 'none' } : null,
    };
  });
}

/** Paying needs a reference and a seller who is still verified; rejecting needs a reason. Both move one request exactly once. */
export async function adminDecideWithdrawal(adminId: string, id: string, decision: 'paid' | 'reject', text: string) {
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid withdrawal id');
  const cur = await Withdrawal.findById(id).select('user status holdUntil').lean();
  if (!cur) throw new ApiError(404, 'Withdrawal not found');
  if (decision === 'paid' && cur.holdUntil && cur.holdUntil.getTime() > Date.now()) {
    throw new ApiError(409, `This is a new payout account, held until ${cur.holdUntil.toISOString()}. Pay it after that (or reject it).`);
  }

  const set: Record<string, unknown> = { decidedBy: adminId, decidedAt: new Date() };
  if (decision === 'paid') {
    if (text.trim().length < 3) throw new ApiError(400, 'Enter the transaction reference from the bank or Telebirr');
    // Never pay an account that was put on hold after it asked.
    await assertSellerVerified(String(cur.user)).catch((e) => {
      throw new ApiError(409, `The seller is not verified any more, so this was not paid (${e instanceof ApiError ? e.message : 'check failed'}).`);
    });
    set.status = 'paid';
    set.paymentReference = text.trim().slice(0, 80);
  } else {
    if (text.trim().length < 3) throw new ApiError(400, 'Give the seller a short reason');
    set.status = 'rejected';
    set.rejectionReason = text.trim().slice(0, 300);
  }
  // The decision and its ledger record are saved together. Only one decision can ever match status "requested".
  const done = await runAtomic(async (session) => {
    const d = await Withdrawal.findOneAndUpdate({ _id: id, status: 'requested' }, { $set: set }, { returnDocument: 'after', session });
    if (!d) return null;
    const type = d.status === 'paid' ? 'payout_completed' : 'withdrawal_rejected';
    await PayoutEntry.updateOne(
      { withdrawal: d._id, type },
      { $setOnInsert: { withdrawal: d._id, user: d.user, type, amountETB: d.amountETB, reference: d.paymentReference, by: adminId } },
      { upsert: true, session },
    );
    return d;
  });
  if (!done) throw new ApiError(409, 'This withdrawal was already decided. Refresh the list.');
  return { status: done.status };
}


// ------------------------------------------------------------------ automatic payouts (Chapa Transfers)

const alertAdmins = (text: string) => sendTelegramToAdmins(text).catch(() => undefined);

/** Puts a payout back in the administrators' queue with a note. The seller's money stays reserved. */
async function backToManual(id: string, note: string) {
  const r = await Withdrawal.updateOne({ _id: id, status: 'processing' }, { $set: { status: 'requested', autoNote: note.slice(0, 300) } });
  if ((r.modifiedCount ?? 0) === 1) {
    void alertAdmins(`⚠️ Automatic payout needs a person: withdrawal ${id}. ${note}`);
    await audit({ actorId: '', role: 'system' }, { action: 'withdrawal.auto.manual', targetType: 'withdrawal', targetId: id, summary: note });
  }
}

/**
 * Sends one requested withdrawal to Chapa. Safety rules:
 *  - only when AUTO_PAYOUTS is on, the amount is within AUTO_PAYOUT_MAX_ETB, the seller is still verified and the bank code is certain;
 *  - the reference (autoRef) is saved and the status set to "processing" BEFORE the provider is called, so a crash or timeout can
 *    always be reconciled with verifyTransfer and the same withdrawal can never be sent twice;
 *  - a clear refusal returns it to the administrators, a timeout leaves it "processing" for the reconciler.
 */
export async function startAutoPayout(id: string): Promise<'processing' | 'manual'> {
  if (!autoPayoutsOn() || !isValidObjectId(id)) return 'manual';
  const w = await Withdrawal.findById(id).select('+accountEnc').lean();
  if (!w || w.status !== 'requested') return 'manual';
  const manual = async (note: string): Promise<'manual'> => {
    await Withdrawal.updateOne({ _id: id, status: 'requested' }, { $set: { autoNote: note } });
    return 'manual';
  };
  if (w.amountETB > config.payout.auto.maxETB) return manual(`Above the automatic limit of ${config.payout.auto.maxETB} ETB: pay manually.`);
  try {
    await assertSellerVerified(String(w.user));
  } catch {
    return manual('Seller is not verified any more: review before paying.');
  }
  let bankCode: string | number | null = null;
  try {
    bankCode = await resolveBankCode(w.method);
  } catch {
    return manual('Could not load bank codes from the provider: pay manually.');
  }
  if (bankCode === null) return manual(`No single Chapa bank code found for "${w.method}": set CHAPA_BANK_CODES or pay manually.`);

  const autoRef = `tm-wd-${id}`;
  const claimed = await Withdrawal.findOneAndUpdate({ _id: id, status: 'requested' }, { $set: { status: 'processing', autoRef, autoStartedAt: new Date(), autoNote: 'Sent to the payment provider' } }, { returnDocument: 'after' });
  if (!claimed) return 'manual'; // someone else (an admin, or a second run) took it
  await audit({ actorId: '', role: 'system' }, { action: 'withdrawal.auto.start', targetType: 'withdrawal', targetId: id, summary: `${w.amountETB} ETB sent to the provider` });
  const account = decryptText(w.accountEnc as string, String(w.user));
  const r = await initiateTransfer({ amountETB: w.amountETB, accountName: w.accountName, accountNumber: account, bankCode, reference: autoRef });
  if (r.outcome === 'rejected') {
    await backToManual(id, `The provider refused the payout: ${r.message || 'no reason given'}. Nothing was sent.`);
    return 'manual';
  }
  if (r.outcome === 'unknown') await Withdrawal.updateOne({ _id: id, status: 'processing' }, { $set: { autoNote: 'Provider did not answer clearly; checking its status automatically' } });
  return 'processing';
}

/** Marks a processing payout as paid. One decision per withdrawal (status filter + unique ledger row), safe to repeat. */
async function finishAutoPayout(id: string, reference: string) {
  await runAtomic(async (session) => {
    const d = await Withdrawal.findOneAndUpdate({ _id: id, status: 'processing' }, { $set: { status: 'paid', paymentReference: reference.slice(0, 80), decidedAt: new Date(), autoNote: 'Paid automatically' } }, { returnDocument: 'after', session });
    if (!d) return;
    await audit({ actorId: '', role: 'system' }, { action: 'withdrawal.auto.paid', targetType: 'withdrawal', targetId: d._id, summary: `${d.amountETB} ETB paid automatically` });
    await PayoutEntry.updateOne(
      { withdrawal: d._id, type: 'payout_completed' },
      { $setOnInsert: { withdrawal: d._id, user: d.user, type: 'payout_completed', amountETB: d.amountETB, reference: d.paymentReference } },
      { upsert: true, session },
    );
  });
}

/** Run by the sweeper every minute: asks the provider what happened to each processing payout. */
export async function reconcileAutoPayouts(): Promise<void> {
  if (!config.chapa.secretKey) return;
  const rows = await Withdrawal.find({ status: 'processing', autoRef: { $exists: true } }).sort({ autoStartedAt: 1 }).limit(20).lean();
  for (const w of rows) {
    try {
      const age = Date.now() - new Date(w.autoStartedAt ?? 0).getTime();
      const v = await verifyTransfer(w.autoRef as string);
      if (v.state === 'success') await finishAutoPayout(String(w._id), v.chapaRef ?? (w.autoRef as string));
      else if (v.state === 'failed') await backToManual(String(w._id), 'The provider reports the payout failed. Nothing was received by the seller: pay manually or reject.');
      else if (v.state === 'not_found' && age > 15 * 60_000) await backToManual(String(w._id), 'The provider has no record of this payout after 15 minutes. It was not sent: pay manually.');
      else if (v.state === 'pending' && age > 6 * 3_600_000 && !String(w.autoNote ?? '').includes('Still waiting')) {
        await Withdrawal.updateOne({ _id: w._id, status: 'processing' }, { $set: { autoNote: 'Still waiting for the provider after 6 hours' } });
        void alertAdmins(`⚠️ Payout ${String(w._id)} is still pending at the provider after 6 hours. Check the Chapa dashboard before doing anything else.`);
      }
    } catch (e) {
      console.error('Payout reconcile failed', String(w._id), (e as Error).message);
    }
  }
}

/**
 * Chapa's "server approval" call for a transfer. We approve ONLY a transfer we started ourselves: the reference must belong to a
 * withdrawal that is "processing", and the amount and account number must equal what the seller asked for. Anything else is
 * refused, so a payout cannot be created from outside even if the transfer API key leaked.
 */
export async function approveTransfer(payload: { reference?: unknown; amount?: unknown; account_number?: unknown }): Promise<boolean> {
  const ref = typeof payload.reference === 'string' ? payload.reference : '';
  if (!/^tm-wd-[a-f0-9]{24}$/i.test(ref)) return false;
  const w = await Withdrawal.findOne({ autoRef: ref, status: 'processing' }).select('+accountEnc').lean();
  if (!w) return false;
  if (!(Number(payload.amount) === w.amountETB)) return false;
  const given = String(payload.account_number ?? '').replace(/[\s-]/g, '');
  if (!given || given !== decryptText(w.accountEnc as string, String(w.user))) return false;
  return true;
}

/** Run by the sweeper: a withdrawal whose new-account hold has ended gets its one automatic-payout attempt now. */
export async function releasePayoutHolds(): Promise<void> {
  const rows = await Withdrawal.find({ status: 'requested', holdUntil: { $lte: new Date() }, holdChecked: { $ne: true } }).select('_id').limit(20).lean();
  for (const w of rows) {
    const claimed = await Withdrawal.findOneAndUpdate({ _id: w._id, status: 'requested', holdChecked: { $ne: true } }, { $set: { holdChecked: true } });
    if (claimed && autoPayoutsOn()) await startAutoPayout(String(w._id)).catch((e) => console.error('Auto payout after hold failed', (e as Error).message));
  }
}
