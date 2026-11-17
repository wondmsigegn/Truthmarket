import { createHmac, timingSafeEqual } from 'crypto';
import type { IncomingHttpHeaders } from 'http';
import { config } from '../config';
import { ApiError } from '../utils/http';

const TIMEOUT_MS = 15_000;

interface InitInput {
  amountETB: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  txRef: string;
  returnUrl: string;
  callbackUrl?: string;
}

async function chapaFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${config.chapa.apiBase}${path}`, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${config.chapa.secretKey}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

/**
 * POST /v1/transaction/initialize
 * Creates a hosted checkout for the exact ETB amount and returns the secure checkout_url.
 */
export async function initializeTransaction(i: InitInput): Promise<{ checkoutUrl: string }> {
  let res: Response;
  try {
    res = await chapaFetch('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        amount: String(i.amountETB),
        currency: 'ETB',
        email: i.email,
        first_name: i.firstName,
        last_name: i.lastName,
        phone_number: i.phone,
        tx_ref: i.txRef,
        return_url: i.returnUrl,
        ...(i.callbackUrl ? { callback_url: i.callbackUrl } : {}),
        customization: { title: 'Truth Market', description: 'Channel purchase with escrow' },
      }),
    });
  } catch (e) {
    console.error('Chapa initialize failed to connect', e);
    throw new ApiError(502, 'The payment provider is not reachable right now. Please try again in a moment.');
  }

  const data = (await res.json().catch(() => ({}))) as { status?: string; message?: unknown; data?: { checkout_url?: string } };
  const url = data.data?.checkout_url;
  if (!res.ok || data.status !== 'success' || !url) {
    console.error('Chapa initialize rejected', res.status, JSON.stringify(data).slice(0, 500));
    throw new ApiError(502, 'The payment provider could not start the payment. Please try again.');
  }
  return { checkoutUrl: url };
}

export interface VerifiedPayment {
  paid: boolean;
  amount: number;
  currency: string;
  txRef: string;
  reference?: string;
  method?: string;
}

/**
 * GET /v1/transaction/verify/:tx_ref
 * The source of truth for "was this paid". Money is never trusted from a webhook body alone.
 * Returns null when Chapa has no such transaction (nothing was paid), and throws when Chapa cannot be reached
 * so the caller can retry later instead of wrongly treating the order as unpaid.
 */
export async function verifyTransaction(txRef: string): Promise<VerifiedPayment | null> {
  let res: Response;
  try {
    res = await chapaFetch(`/transaction/verify/${encodeURIComponent(txRef)}`);
  } catch (e) {
    console.error('Chapa verify failed to connect', e);
    throw new ApiError(502, 'Could not reach the payment provider to confirm the payment');
  }
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) {
    console.error('Chapa verify error', res.status);
    throw new ApiError(502, 'The payment provider could not confirm the payment');
  }
  const body = (await res.json().catch(() => ({}))) as {
    status?: string;
    data?: { status?: string; amount?: string | number; currency?: string; tx_ref?: string; reference?: string; method?: string };
  };
  const d = body.data;
  if (!d) return null;
  return {
    paid: body.status === 'success' && d.status === 'success',
    amount: Number(d.amount),
    currency: String(d.currency ?? ''),
    txRef: String(d.tx_ref ?? txRef),
    reference: d.reference ? String(d.reference) : undefined,
    method: d.method ? String(d.method) : undefined,
  };
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Chapa signs webhooks with HMAC-SHA256 (key = your webhook secret) and sends the hex digest in the
 * `x-chapa-signature` / `Chapa-Signature` headers.
 *
 * Chapa's documentation hashes `JSON.stringify(req.body)` but does not say whether that equals the exact bytes
 * it sent, so two digests are accepted: one over the raw bytes, one over the compact re-serialised JSON.
 * A forged request still needs the secret to produce either. Even a valid signature only triggers
 * settlePayment, which asks Chapa's verify API before any money state changes.
 */
export function verifyWebhookSignature(rawBody: Buffer, headers: IncomingHttpHeaders, secret: string = config.chapa.webhookSecret): boolean {
  if (!secret) return false;
  const digests = [createHmac('sha256', secret).update(rawBody).digest('hex')];
  try {
    const compact = JSON.stringify(JSON.parse(rawBody.toString('utf8')));
    digests.push(createHmac('sha256', secret).update(compact).digest('hex'));
  } catch {
    /* not JSON: only the raw digest can match, and the handler rejects the body afterwards */
  }
  return ['x-chapa-signature', 'chapa-signature']
    .map((h) => headers[h])
    .some((v) => typeof v === 'string' && v.length > 0 && digests.some((d) => safeEqual(v.trim().toLowerCase(), d)));
}

// ------------------------------------------------------------------ transfers (seller payouts) and refunds
//
// Endpoints (Chapa developer docs): POST /transfers, GET /transfers/verify/<reference>, GET /banks,
// POST /refund/<tx_ref>, GET /refund/<ref_id>/verify. The docs do not publish every response field, so every reader below is
// defensive: only an EXACT success word counts as success, an unknown shape counts as "still pending", and an unclear network
// outcome is reported as "unknown" so the caller never pays twice or refunds twice.

const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

export interface BankInfo { code: string | number; name: string }
let bankCache: { at: number; banks: BankInfo[] } | null = null;

export async function listBanks(): Promise<BankInfo[]> {
  if (bankCache && Date.now() - bankCache.at < 3_600_000) return bankCache.banks;
  const res = await chapaFetch('/banks');
  if (!res.ok) throw new ApiError(502, 'Could not load the bank list from the payment provider');
  const body = (await res.json().catch(() => ({}))) as { data?: { id?: string | number; code?: string | number; name?: string }[] };
  const banks = (body.data ?? []).filter((b) => (b.id ?? b.code) !== undefined && b.name).map((b) => ({ code: (b.id ?? b.code) as string | number, name: String(b.name) }));
  bankCache = { at: Date.now(), banks };
  return banks;
}

/** Words that identify each payout method in Chapa's bank list. A method resolves only when EXACTLY ONE bank matches. */
const BANK_WORDS: Record<string, RegExp> = {
  telebirr: /tele\s*birr/i, cbe_birr: /cbe\s*birr/i, cbe: /commercial bank of ethiopia|^cbe$/i, awash: /awash/i, dashen: /dashen/i,
  abyssinia: /abyssinia|boa/i, wegagen: /wegagen/i, hibret: /hibret|united/i, nib: /nib/i, zemen: /zemen/i, oromia: /oromia/i,
  bunna: /bunna/i, enat: /enat/i, berhan: /berhan/i,
};

/** The Chapa bank code for one of our payout methods, or null when it cannot be decided safely (then the payout stays manual). */
export async function resolveBankCode(method: string): Promise<string | number | null> {
  const fixed = config.payout.auto.bankCodes[method];
  if (fixed !== undefined && fixed !== '') return fixed;
  const re = BANK_WORDS[method];
  if (!re) return null;
  const hits = (await listBanks()).filter((b) => re.test(b.name) && (method === 'cbe' ? !/birr/i.test(b.name) : true));
  return hits.length === 1 ? hits[0].code : null;
}

export type CallOutcome = 'queued' | 'rejected' | 'unknown';

/** POST /transfers. 'rejected' = Chapa clearly refused (nothing was sent). 'unknown' = timeout or server error: it may or may not have been created. */
export async function initiateTransfer(i: { amountETB: number; accountName: string; accountNumber: string; bankCode: string | number; reference: string }): Promise<{ outcome: CallOutcome; message: string }> {
  let res: Response;
  try {
    res = await chapaFetch('/transfers', {
      method: 'POST',
      body: JSON.stringify({ account_name: i.accountName, account_number: i.accountNumber, amount: String(i.amountETB), currency: 'ETB', reference: i.reference, bank_code: Number(i.bankCode) || i.bankCode }),
    });
  } catch {
    return { outcome: 'unknown', message: 'Could not reach the payment provider' };
  }
  const body = (await res.json().catch(() => ({}))) as { status?: string; message?: unknown };
  const message = typeof body.message === 'string' ? body.message : JSON.stringify(body.message ?? '');
  if (res.ok && lower(body.status) === 'success') return { outcome: 'queued', message };
  if (res.status >= 400 && res.status < 500) return { outcome: 'rejected', message };
  return { outcome: 'unknown', message };
}

export type TransferState = 'success' | 'failed' | 'pending' | 'not_found';

/** GET /transfers/verify/<reference>. Only status "success" is paid; failed/reversed/cancelled is failed; anything else keeps waiting. */
export async function verifyTransfer(reference: string): Promise<{ state: TransferState; chapaRef?: string }> {
  let res: Response;
  try {
    res = await chapaFetch(`/transfers/verify/${encodeURIComponent(reference)}`);
  } catch {
    return { state: 'pending' };
  }
  if (res.status === 404) return { state: 'not_found' };
  if (!res.ok) return { state: 'pending' };
  const body = (await res.json().catch(() => ({}))) as { data?: { status?: string; chapa_transfer_id?: string; reference?: string } };
  const st = lower(body.data?.status);
  const chapaRef = body.data?.chapa_transfer_id ?? body.data?.reference;
  if (st === 'success' || st === 'successful') return { state: 'success', chapaRef: chapaRef ? String(chapaRef) : undefined };
  if (['failed', 'reversed', 'cancelled', 'canceled', 'rejected', 'reverted'].includes(st)) return { state: 'failed' };
  return { state: 'pending' };
}

/** POST /refund/<tx_ref>. Returns the provider's refund id on success. 'unknown' never retries by itself: an admin checks it. */
export async function initiateRefund(txRef: string, i: { amountETB: number; reference: string; reason: string }): Promise<{ outcome: CallOutcome; refId?: string; message: string }> {
  let res: Response;
  try {
    res = await chapaFetch(`/refund/${encodeURIComponent(txRef)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ amount: String(i.amountETB), reference: i.reference, reason: i.reason.slice(0, 120) }).toString(),
    });
  } catch {
    return { outcome: 'unknown', message: 'Could not reach the payment provider' };
  }
  const body = (await res.json().catch(() => ({}))) as { status?: string; message?: unknown; data?: { ref_id?: string }; ref_id?: string };
  const message = typeof body.message === 'string' ? body.message : JSON.stringify(body.message ?? '');
  const refId = body.data?.ref_id ?? body.ref_id;
  if (res.ok && lower(body.status) !== 'failed' && refId) return { outcome: 'queued', refId: String(refId), message };
  if (res.status >= 400 && res.status < 500) return { outcome: 'rejected', message };
  return { outcome: 'unknown', message };
}

export type RefundState = 'refunded' | 'reversed' | 'pending';

/** GET /refund/<ref_id>/verify. initiated/processing keep waiting; "refunded" is done; "reversed" means the money came back to us. */
export async function verifyRefund(refId: string): Promise<RefundState> {
  try {
    const res = await chapaFetch(`/refund/${encodeURIComponent(refId)}/verify`);
    if (!res.ok) return 'pending';
    const body = (await res.json().catch(() => ({}))) as { data?: { status?: string } };
    const st = lower(body.data?.status);
    if (st === 'refunded') return 'refunded';
    if (st === 'reversed') return 'reversed';
    return 'pending';
  } catch {
    return 'pending';
  }
}
