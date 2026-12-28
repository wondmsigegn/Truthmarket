import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { assertKycConfig, assertPaymentConfig, assertProductionConfig, config, paymentsMode } from './config';
import { manualPayOn } from './services/manualPay';
import manualPayRoutes from './routes/manualPayRoutes';
import myPaymentsRoutes from './routes/myPaymentsRoutes';
import { apiSecurityHeaders, sanitizeRequest } from './middleware/sanitize';
import { errorHandler, notFound } from './middleware/errorHandler';
import adminRoutes from './routes/adminRoutes';
import visitRoutes from './routes/visitRoutes';
import rateRoutes from './routes/rateRoutes';
import assistantRoutes from './routes/assistantRoutes';
import authRoutes from './routes/authRoutes';
import disputeRoutes from './routes/disputeRoutes';
import escrowRoutes from './routes/escrowRoutes';
import orderChatRoutes from './routes/orderChatRoutes';
import supportRoutes from './routes/supportRoutes';
import kycRoutes from './routes/kycRoutes';
import listingRoutes from './routes/listingRoutes';
import receiptRoutes from './routes/receiptRoutes';
import screenshotRoutes from './routes/screenshotRoutes';
import reportRoutes from './routes/reportRoutes';
import favoriteRoutes from './routes/favoriteRoutes';
import notificationRoutes from './routes/notificationRoutes';
import savedSearchRoutes from './routes/savedSearchRoutes'; // tm-savedsearch
import shareRoutes from './routes/shareRoutes'; // tm-share
import reviewRoutes from './routes/reviewRoutes';
import walletRoutes from './routes/walletRoutes';
import telegramRoutes from './routes/telegramRoutes'; // tm-tgbot
import { registerWebhook } from './services/telegramBot'; // tm-tgbot
import webhookRoutes from './routes/webhookRoutes';
import { reportError, heartbeat } from './services/monitor';
import { startSweeper } from './services/escrowService';
import { startDailySummary } from './services/dailySummary'; // tm-dailysummary
import { getRates } from './services/settings';

const app = express();
const startedAt = Date.now();

app.disable('x-powered-by');
if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);
app.use(helmet());
app.use('/api', apiSecurityHeaders);
// One ceiling for every visitor address. Generous, because many phones on one mobile network can share an address;
// the login, code and money routes have their own much stricter limits.
app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false, skip: (req) => req.path.startsWith('/webhook') || req.path === '/health', message: { error: 'Too many requests. Slow down and try again in a minute.' } }));

// Chapa calls the webhook server-to-server (no browser, no CORS) and needs the RAW body for signature checking,
// so it is mounted BEFORE the JSON parser.
app.use('/api/webhook', webhookRoutes);

app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin tools (no Origin header) and the configured browser origins.
      if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
      cb(null, false); // no CORS headers: the browser blocks the page, and it is not logged as a server error
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
// Identity routes carry the ID photo and parse their own (larger) body, so they sit before the small global limit.
app.use('/api/kyc', kycRoutes);
app.use('/api/receipts', receiptRoutes); // own larger body limit, like the ID photo route
app.use('/api/listing-screenshots', screenshotRoutes); // own larger body limit (dashboard screenshot)
app.use(express.json({ limit: '100kb' }));
app.use(sanitizeRequest);

// Readiness for uptime monitors (UptimeRobot, Better Stack): database answers a ping AND the background sweeper is alive.
// /api/health stays the cheap liveness check Render uses; this one returns 503 when something is really wrong.
app.get('/api/ready', async (_req, res) => {
  let db = false;
  try {
    await mongoose.connection.db?.admin().ping();
    db = mongoose.connection.readyState === 1;
  } catch {
    db = false;
  }
  const age = heartbeat.sweepAt ? Date.now() - heartbeat.sweepAt : null;
  const sweeper = age === null ? Date.now() - startedAt < 5 * 60_000 : age < 5 * 60_000; // allow the first 5 minutes after boot
  const ok = db && sweeper;
  res.status(ok ? 200 : 503).json({ ok, db, sweeper, sweeperAgeSeconds: age === null ? null : Math.round(age / 1000) });
});
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, db: mongoose.connection.readyState === 1 });
});
// Money rules for the browser, so the screens always show the same numbers the server uses.
app.get('/api/config', async (_req, res, next) => {
  try {
    // Rates and fees are never sent to browsers: buyers and sellers each get a single, final amount from the listing and order endpoints.
    res.json({ inspectionHours: config.inspectionMs / 3_600_000, usdToEtb: config.usdToEtb, paymentsMode: manualPayOn() ? 'live' : paymentsMode() });
  } catch (e) {
    next(e);
  }
});
app.use('/api/visit', visitRoutes);
app.use('/api/rate', rateRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/escrow', orderChatRoutes);
app.use('/api/escrow', escrowRoutes);
app.use('/api/disputes', disputeRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/saved-searches', savedSearchRoutes);
app.use('/api/manual-pay', manualPayRoutes);
app.use('/api/my-payments', myPaymentsRoutes); // tm-savedsearch
app.use('/s', shareRoutes); // tm-share
app.use('/api/support', supportRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/telegram', telegramRoutes); // tm-tgbot
app.use('/api/admin', adminRoutes); // every route here is behind requireAuth + requireAdmin

app.use(notFound);
app.use(errorHandler);

async function main() {
  assertProductionConfig();
  assertPaymentConfig();
  assertKycConfig();
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongoUri);
  // Create any index declared in the models that is missing. createIndexes only ADDS indexes; syncIndexes would also
  // drop indexes that are not in the code, which is not safe on a database that already holds real data.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  await getRates(); // creates the commission settings document (rates from the environment, 9% / 9% by default) the first time
  const server = app.listen(config.port, () => {
    console.log(`Truth Market API listening on :${config.port} (payments: ${paymentsMode()})`);
  });
  server.requestTimeout = 30_000; // a request that takes longer than 30s to arrive is dropped (slow-connection attacks)
  server.headersTimeout = 15_000;
  startSweeper();
  startDailySummary(); // tm-dailysummary
  void registerWebhook(); // tm-tgbot: tells Telegram where to send bot messages (only when the bot is set up in Render)

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('unhandledRejection', (r) => reportError(r, 'unhandledRejection'));
process.on('uncaughtException', (e) => {
  reportError(e, 'uncaughtException');
  setTimeout(() => process.exit(1), 500).unref();
});

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});

export default app;
