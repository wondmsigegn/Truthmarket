import { Listing } from '../models/Listing';
import { EscrowOrder } from '../models/EscrowOrder';
import { Dispute } from '../models/Dispute';
import { Withdrawal } from '../models/Withdrawal';
import { User } from '../models/User';
import { OPEN_ORDER_STATUSES } from '../models/EscrowOrder';
import { sendTelegramToAdmins } from './notify';

/**
 * tm-dailysummary: one short Telegram message to the admin chat every morning (08:00, Ethiopia time).
 *  - real counts straight from the database; no names, no money amounts, no secrets;
 *  - once per day (kept in memory; if the server restarts inside the 08:00 hour it may repeat once);
 *  - DAILY_SUMMARY=false switches it off; if Telegram is not set up the send does nothing;
 *  - best effort: it never throws and never blocks the sweep or any request.
 */
const HOUR_ETHIOPIA = 8;
let lastDay = '';

export async function buildSummary(): Promise<string> {
  const since = new Date(Date.now() - 24 * 3600_000);
  const [newListings, pendingListings, openOrders, openDisputes, payouts, kyc] = await Promise.all([
    Listing.countDocuments({ createdAt: { $gte: since } }),
    Listing.countDocuments({ status: 'pending' }),
    EscrowOrder.countDocuments({ status: { $in: OPEN_ORDER_STATUSES } }),
    Dispute.countDocuments({ status: 'open' }),
    Withdrawal.countDocuments({ status: 'requested' }),
    User.countDocuments({ 'kyc.status': 'pending_review' }),
  ]);
  return [
    'Truth Market: ዕለታዊ ማጠቃለያ',
    `አዲስ ዝርዝሮች (ባለፉት 24 ሰዓት): ${newListings}`,
    `ፈቃድ የሚጠብቁ ዝርዝሮች: ${pendingListings}`,
    `ክፍት ትዕዛዞች: ${openOrders}`,
    `ክፍት ክርክሮች: ${openDisputes}`,
    `ገንዘብ ማውጫ ጥያቄዎች (የሚጠብቁ): ${payouts}`,
    `የመታወቂያ ግምገማ የሚጠብቁ: ${kyc}`,
  ].join('\n');
}

async function tick(): Promise<void> {
  try {
    const eth = new Date(Date.now() + 3 * 3600_000); // Ethiopia is UTC+3 all year
    if (eth.getUTCHours() !== HOUR_ETHIOPIA) return;
    const day = eth.toISOString().slice(0, 10);
    if (lastDay === day) return;
    lastDay = day;
    await sendTelegramToAdmins(await buildSummary());
  } catch (e) {
    console.error('Daily summary failed', (e as Error).message);
  }
}

export function startDailySummary(): void {
  if (process.env.NODE_ENV === 'test' || process.env.DAILY_SUMMARY === 'false') return;
  const t = setInterval(() => void tick(), 10 * 60_000);
  t.unref();
}
