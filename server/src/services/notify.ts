import { config } from '../config';
import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { User } from '../models/User';
import { Notification } from '../models/Notification';
import { sendEmail } from './email';
import { sendSms } from './sms';

/**
 * Order notifications. Two channels:
 *  - SMS to the buyer / seller (Afro Message, same provider as the ID check), Amharic first then English.
 *  - Telegram message to the team's admin chat (disputes, anything needing a human).
 * Everything here is best effort and fire-and-forget: a failed SMS is logged and NEVER blocks or rolls back a payment,
 * a release or a refund. Each event is sent at most once per order (atomic `notified.<event>` flag).
 */
export type OrderEvent = 'ordered' | 'paid' | 'transferred' | 'completed' | 'refunded' | 'disputed' | 'resolved';

/** Test builds record what would have been sent instead of calling a network. */
export const sentLog: { channel: 'sms' | 'telegram'; to: string; text: string }[] = [];
const isTest = process.env.NODE_ENV === 'test';

export async function sendTelegramToAdmins(text: string): Promise<void> {
  const { telegramBotToken: token, telegramAdminChatId: chat } = config.notify;
  if (isTest) { sentLog.push({ channel: 'telegram', to: 'admins', text }); return; }
  if (!token || !chat) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 3500), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) console.error('Telegram notify refused', res.status);
  } catch (e) {
    console.error('Telegram notify failed', (e as Error).message);
  }
}

async function smsToUser(userId: unknown, am: string, en: string): Promise<void> {
  // The in-app bell always gets the message; the SMS below is only sent when an SMS provider is set up.
  try {
    await Notification.create(<never>{ user: userId, am: am.replace(/^Truth Market:\s*/, ''), en: en.replace(/^Truth Market:\s*/, '') });
  } catch (e) {
    console.error('In-app notification failed', (e as Error).message);
  }
  // Email goes out whenever an email provider is set up (independent of SMS).
  try {
    const eu = await User.findById(userId).select('email').lean();
    if (eu?.email) await sendEmail(eu.email, 'Truth Market', `${en}\n\n${am}`);
  } catch (e) {
    console.error('Email notify failed', (e as Error).message);
  }
  if (!config.notify.sms && !isTest) return;
  try {
    const u = await User.findById(userId).select('phone').lean();
    if (!u?.phone) return;
    const text = en; // tm-smscost: English only. Amharic characters make one SMS cost 3x more; the in-app bell still shows both languages.
    if (isTest) { sentLog.push({ channel: 'sms', to: u.phone, text }); return; }
    await sendSms(u.phone, text);
  } catch (e) {
    console.error('SMS notify failed', (e as Error).message);
  }
}

const etb = (n: number) => `${Math.round(n).toLocaleString('en-US')} ETB`;

/** Sends the messages for an order event exactly once. Never throws. */
export async function notifyOrder(orderId: unknown, ev: OrderEvent, extra: { note?: string } = {}): Promise<void> {
  try {
    const claim = await EscrowOrder.updateOne({ _id: orderId, [`notified.${ev}`]: { $ne: true } }, { $set: { [`notified.${ev}`]: true } });
    if ((claim.modifiedCount ?? 0) !== 1) return; // already sent (or order missing)
    const o = await EscrowOrder.findById(orderId).lean();
    if (!o) return;
    const l = await Listing.findById(o.listing).select('handle').lean();
    const h = l?.handle ?? 'your listing';
    const hours = Math.round(config.inspectionMs / 3_600_000);
    const net = etb(o.sellerEscrowETB || 0);
    const gross = etb(o.totalETB || o.priceETB);
    switch (ev) {
      case 'ordered': {
        // tm-ordered: a buyer started an order. Tell the seller right away (once).
        const sellerOk = await User.exists({ _id: o.seller, isVerified: true });
        const text = `Truth Market: A buyer started an order for ${h}. We will tell you when the payment is confirmed.` + (sellerOk ? '' : ' Verify your National ID in the app now; you need it to hand over the account and to withdraw.');
        await smsToUser(o.seller, text, text);
        break;
      }
      case 'paid':
        // tm-buy-unverified: the buyer paid but the seller has not passed the ID check yet.
        if (!(await User.exists({ _id: o.seller, isVerified: true }))) {
          await smsToUser(
            o.seller,
            `Truth Market: Verify your National ID in the app now. You need it to hand over ${h} and to withdraw the money.`,
            `Truth Market: Verify your National ID in the app now. You need it to hand over ${h} and to withdraw the money.`,
          );
          await sendTelegramToAdmins(`⚠️ Order ${String(o._id)} (${h}), ${gross} is paid but the seller has not verified their ID. The money stays locked until they do. If they do not, refund the buyer.`);
        }
        await smsToUser(o.buyer, `Truth Market: ክፍያዎ ደርሷል (${h})። ገንዘቡ በኤስክሮ ተይዟል።`, `Truth Market: payment received for ${h}. Funds are held in escrow.`);
        await smsToUser(o.seller, `Truth Market: ገዢው ለ${h} ከፍሏል። አካውንቱን አሁን ያስተላልፉ።`, `Truth Market: buyer paid for ${h}. Transfer the account now.`);
        break;
      case 'transferred':
        await smsToUser(o.buyer, `Truth Market: ሻጩ ${h} ተላልፏል ብሏል። በ${hours} ሰዓት ውስጥ ይፈትሹ፤ ያረጋግጡ ወይም ችግር ያሳውቁ።`, `Truth Market: the seller says ${h} was transferred. Check it within ${hours}h, then confirm or report a problem.`);
        break;
      case 'completed':
        await smsToUser(o.seller, `Truth Market: የ${h} ሽያጭ ተጠናቀቀ። ${net} ማውጣት ይችላሉ።`, `Truth Market: sale of ${h} completed. ${net} is ready to withdraw.`);
        await smsToUser(o.buyer, `Truth Market: ትዕዛዝዎ ተጠናቀቀ። ሻጩን ደረጃ ይስጡ።`, `Truth Market: your order is complete. Please rate the seller.`);
        break;
      case 'refunded':
        await smsToUser(o.buyer, `Truth Market: ለ${h} የከፈሉት ${gross} ተመላሽ ተደርጓል።`, `Truth Market: your payment of ${gross} for ${h} is being refunded.`);
        break;
      case 'disputed':
        await smsToUser(o.seller, `Truth Market: ገዢው በ${h} ላይ ቅሬታ አቅርቧል። ድጋፍ ቡድናችን ይመረምራል፤ መልስዎን በትዕዛዙ ገጽ ይጻፉ።`, `Truth Market: the buyer reported a problem with ${h}. Our team will review; add your reply on the order page.`);
        await sendTelegramToAdmins(`⚠️ New dispute on order ${String(o._id)} (${h}), ${gross}. Open Admin > Disputes.`);
        break;
      case 'resolved':
        await smsToUser(o.buyer, `Truth Market: በ${h} ላይ ያለው ክርክር ተወስኗል። ${extra.note ?? ''}`.trim(), `Truth Market: the dispute on ${h} was decided. ${extra.note ?? ''}`.trim());
        await smsToUser(o.seller, `Truth Market: በ${h} ላይ ያለው ክርክር ተወስኗል። ${extra.note ?? ''}`.trim(), `Truth Market: the dispute on ${h} was decided. ${extra.note ?? ''}`.trim());
        break;
    }
  } catch (e) {
    console.error('notifyOrder failed', ev, (e as Error).message);
  }
}
