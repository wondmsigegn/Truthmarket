import crypto from 'crypto';
import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { SupportMessage } from '../models/SupportMessage'; // tm-tgsupport
import { Notification } from '../models/Notification'; // tm-tgreply
import { audit } from './audit'; // tm-tgreply
import { User } from '../models/User';
import { sendTelegramToAdmins } from './notify'; // tm-tgsupport

/**
 * Customer Telegram bot (separate from the admin bot in notify.ts). Settings live ONLY in Render:
 *   TELEGRAM_PUBLIC_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET (any long random text), optional TELEGRAM_BOT_USERNAME, PUBLIC_APP_URL, PUBLIC_API_URL.
 * It never shows prices or moves money: it shows listings, order status and forwards the in-app bell messages.
 */
const token = () => process.env.TELEGRAM_PUBLIC_BOT_TOKEN ?? '';
const secret = () => process.env.TELEGRAM_WEBHOOK_SECRET ?? '';
const botUser = () => process.env.TELEGRAM_BOT_USERNAME ?? 'Truthmarketapp_bot';
const appUrl = () => (process.env.PUBLIC_APP_URL ?? 'https://truthmarket-pi.vercel.app').replace(/\/$/, '');
const isTest = process.env.NODE_ENV === 'test';

export const botConfigured = () => !!token() && !!secret();

async function tg(method: string, body: Record<string, unknown>): Promise<boolean> {
  if (isTest || !token()) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) console.error('Telegram bot call refused', method, res.status);
    return res.ok;
  } catch (e) {
    console.error('Telegram bot call failed', method, (e as Error).message);
    return false;
  }
}

type Button = { text: string; url?: string; web_app?: { url: string } };

function send(chatId: string | number, text: string, buttons: Button[][] = []) {
  return tg('sendMessage', {
    chat_id: chatId,
    text: text.slice(0, 3500),
    disable_web_page_preview: true,
    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

const openApp = (path = '/', label = 'Open Truth Market'): Button[] => [{ text: label, web_app: { url: appUrl() + path } }];

/* ---------- linking an account ---------- */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const hashCode = (c: string) => crypto.createHash('sha256').update(c.toUpperCase()).digest('hex');

export async function createLinkCode(userId: string): Promise<{ code: string; url: string }> {
  let code = '';
  for (let i = 0; i < 8; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  await User.updateOne({ _id: userId }, { $set: { telegramLink: { hash: hashCode(code), expiresAt: new Date(Date.now() + 10 * 60_000) } } });
  return { code, url: `https://t.me/${botUser()}?start=${code}` };
}

export async function unlinkUser(userId: string) {
  await User.updateOne({ _id: userId }, { $unset: { telegramChatId: '', telegramLink: '' } });
}

async function linkChat(chatId: string, code: string): Promise<boolean> {
  if (!/^[A-Za-z0-9]{6,12}$/.test(code)) return false;
  const user = await User.findOneAndUpdate(
    { 'telegramLink.hash': hashCode(code), 'telegramLink.expiresAt': { $gt: new Date() } },
    { $set: { telegramChatId: chatId }, $unset: { telegramLink: '' } },
    { returnDocument: 'after' },
  ).select('_id name');
  if (!user) return false;
  // one Telegram chat belongs to one account
  await User.updateMany({ telegramChatId: chatId, _id: { $ne: user._id } }, { $unset: { telegramChatId: '' } });
  return true;
}

/* ---------- messages from the bell ---------- */
export async function pushNotification(userId: string, am: string, en: string, link: string) {
  if (isTest || !token()) return;
  const u = await User.findById(userId).select('telegramChatId').lean();
  if (!u?.telegramChatId) return;
  const path = link.startsWith('/') ? link : '/orders';
  const linkLine = path.startsWith('/listing/') ? `\n\n${appUrl()}${path}` : ''; // tm-alertplatforms: the plain link too
  await send(u.telegramChatId, `🔔 ${en}\n\n${am}${linkLine}`, [openApp(path, 'Open')]);
}

/** Private one-time message (for example a withdrawal code). True only when Telegram accepted it. */
export async function sendPrivateText(userId: string, text: string): Promise<boolean> {
  if (isTest || !token()) return false;
  const u = await User.findById(userId).select('telegramChatId').lean();
  if (!u?.telegramChatId) return false;
  return send(u.telegramChatId, text);
}

/* ---------- commands ---------- */
const STATUS_TEXT: Record<string, string> = {
  PENDING_PAYMENT: 'Waiting for payment',
  FUNDS_HELD_IN_ESCROW: 'Paid - money held safely',
  TRANSFERRED: 'Handed over - inspection running',
  COMPLETED: 'Completed',
  DISPUTED: 'Problem reported',
  CANCELLED: 'Cancelled',
  REFUND_REQUIRED: 'Refund being prepared',
  REFUNDED: 'Refunded',
};

async function cmdMarket(chatId: string) {
  const items = await Listing.find({ status: 'active' }).sort({ createdAt: -1 }).limit(6).select('platform handle category').lean();
  if (!items.length) return send(chatId, 'No listings right now. Please check again soon.', [openApp('/')]);
  const lines = items.map((l, i) => `${i + 1}. ${l.platform} @${l.handle} (${l.category})`).join('\n');
  const rows: Button[][] = items.map((l) => [{ text: `${l.platform} @${l.handle}`, web_app: { url: `${appUrl()}/listing/${l._id}` } }]);
  rows.push(openApp('/', 'See all in the market'));
  return send(chatId, `Newest listings:\n\n${lines}`, rows);
}

async function cmdOrders(chatId: string) {
  const u = await User.findOne({ telegramChatId: chatId }).select('_id').lean();
  if (!u) return send(chatId, 'Your Truth Market account is not connected yet. On the website open Account > Telegram alerts > Connect Telegram.', [openApp('/account', 'Open Account')]);
  const orders = await EscrowOrder.find({ $or: [{ buyer: u._id }, { seller: u._id }] }).sort({ createdAt: -1 }).limit(5).populate('listing', 'platform handle').lean();
  if (!orders.length) return send(chatId, 'You have no orders yet.', [openApp('/')]);
  const lines = orders.map((o, i) => {
    const l = o.listing as unknown as { platform?: string; handle?: string } | null;
    const role = String(o.buyer) === String(u._id) ? 'Buying' : 'Selling';
    return `${i + 1}. ${role} ${l?.platform ?? ''} @${l?.handle ?? ''}: ${STATUS_TEXT[o.status] ?? o.status}`;
  });
  return send(chatId, `Your latest orders:\n\n${lines.join('\n')}`, [openApp('/orders', 'Open my orders')]);
}

export async function handleUpdate(update: any): Promise<void> {
  const msg = update?.message;
  if (!msg || typeof msg.text !== 'string' || msg.chat?.type !== 'private') return;
  const chatId = String(msg.chat.id);
  const [cmdRaw, arg = ''] = msg.text.trim().split(/\s+/, 2);
  const cmd = cmdRaw.split('@')[0].toLowerCase();

  if (cmd === '/start') {
    if (arg) {
      const ok = await linkChat(chatId, arg);
      return void (await send(chatId, ok
        ? '✅ Connected! You will now get payment and order alerts here. Use /orders to see your orders.'
        : 'This connect code is wrong or expired. On the website press "Connect Telegram" again.', [openApp('/account', 'Open Account')]));
    }
    return void (await send(chatId, 'Welcome to Truth Market 🛡️\nBuy and sell social-media accounts and websites safely with escrow.\n\n/market - newest listings\n/orders - your orders\n/help - all commands', [openApp('/')]));
  }
  if (cmd === '/market') return void (await cmdMarket(chatId));
  if (cmd === '/orders') return void (await cmdOrders(chatId));
  if (cmd === '/unlink') {
    await User.updateMany({ telegramChatId: chatId }, { $unset: { telegramChatId: '' } });
    return void (await send(chatId, 'Disconnected. You will no longer get alerts here.'));
  }
  // tm-tgreply: a linked ADMIN who replies (Telegram "Reply") to a forwarded support message answers that user.
  const refText: string = msg.reply_to_message?.text ?? '';
  const ref = /\[ref:([a-f0-9]{24})\]/.exec(refText);
  if (ref && !msg.text.startsWith('/')) {
    const adm = await User.findOne({ telegramChatId: chatId, role: 'admin' }).select('_id').lean();
    if (adm) {
      const target = await User.findById(ref[1]).select('_id').lean();
      if (!target) return void (await send(chatId, 'That user was not found.'));
      const reply = msg.text.trim().slice(0, 1000);
      await SupportMessage.create({ user: target._id, sender: adm._id, from: 'admin', text: reply, readByAdmin: true });
      const short = `Support: ${reply.slice(0, 340)}`;
      await Notification.create({ user: target._id, am: short, en: short, link: '/support' }).catch(() => undefined);
      await audit({ actorId: String(adm._id), role: 'admin' }, { action: 'support.reply', targetType: 'user', targetId: target._id, summary: 'reply (via Telegram bot)' });
      return void (await send(chatId, '✅ Reply sent.'));
    }
  }
  // tm-tgsupport: any plain text (or /support text) goes to the Truth Market team, same inbox as the website's Support chat.
  if (!cmd.startsWith('/') || cmd === '/support') {
    const text = msg.text.trim().replace(/^\/support(@\w+)?\s*/i, '').slice(0, 1000);
    if (!text) return void (await send(chatId, 'Write your question here and the team will answer you.'));
    const u = await User.findOne({ telegramChatId: chatId }).select('_id name').lean();
    if (!u) return void (await send(chatId, 'To write to support, first connect your Truth Market account: on the website open Account > Telegram alerts > Connect Telegram.', [openApp('/account', 'Open Account')]));
    if ((await SupportMessage.countDocuments({ user: u._id })) >= 500) return void (await send(chatId, 'This conversation is full. Please write to us on the website.'));
    const last = await SupportMessage.findOne({ user: u._id }).sort({ createdAt: -1 }).select('from createdAt').lean();
    await SupportMessage.create({ user: u._id, sender: u._id, from: 'user', text, readByUser: true });
    void forwardSupportToAdmins(String(u._id), u.name ?? 'A user', undefined, text).then((n) => (n ? undefined : sendTelegramToAdmins(`💬 ${u.name ?? 'A user'} (via bot):\n${text}`))).catch(() => undefined);
    return void (await send(chatId, '✅ Sent to the team. The answer will come here and in the app.'));
  }
  return void (await send(chatId, '/market - newest listings\n/orders - your orders\n/unlink - stop alerts here\n\nPayments, handover and refunds are always done inside the app.', [openApp('/')]));
}

export function secretMatches(header: unknown): boolean {
  const s = secret();
  if (!s || typeof header !== 'string') return false;
  const a = Buffer.from(header);
  const b = Buffer.from(s);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Called once at start-up: tells Telegram where to send messages. Needs the public address of this server. */
export async function registerWebhook(): Promise<void> {
  if (isTest || !botConfigured()) return;
  const base = (process.env.PUBLIC_API_URL ?? process.env.RENDER_EXTERNAL_URL ?? '').replace(/\/$/, '');
  if (!base) { console.warn('Telegram bot: no PUBLIC_API_URL / RENDER_EXTERNAL_URL, webhook not registered'); return; }
  const ok = await tg('setWebhook', { url: `${base}/api/telegram/webhook`, secret_token: secret(), allowed_updates: ['message'], drop_pending_updates: true });
  await tg('setMyCommands', { commands: [
    { command: 'market', description: 'Newest listings' },
    { command: 'orders', description: 'My orders' },
    { command: 'help', description: 'Help' },
    { command: 'unlink', description: 'Stop alerts here' },
  ] });
  console.log(`Telegram bot webhook ${ok ? 'registered' : 'NOT registered'}`);
}

/** tm-tgreply: sends a support message (with its text) to every linked admin. Returns how many admins got it (0 = fall back to the admin bot). */
export async function forwardSupportToAdmins(userId: string, name: string, about: string | undefined, text: string): Promise<number> {
  if (isTest || !token()) return 0;
  const admins = await User.find({ role: 'admin', telegramChatId: { $exists: true, $ne: null } }).select('telegramChatId').lean();
  let n = 0;
  for (const a of admins) {
    if (await send(a.telegramChatId as string, `💬 ${name}${about ? ` (about ${about})` : ''}:\n${text}\n\n↩️ Reply to this message to answer. [ref:${userId}]`)) n++;
  }
  return n;
}
