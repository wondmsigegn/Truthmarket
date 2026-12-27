import { createHash } from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config';
import { SiteVisit } from '../models/SiteVisit';
import { asyncHandler } from '../utils/http';

const router = Router();
const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|httpclient|headless/i;
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Public, anonymous, once per browser session. Counts unique visitors per day; stores only a salted hash, never the IP. */
router.post(
  '/',
  rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }),
  asyncHandler(async (req, res) => {
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300);
    if (!ua || BOT.test(ua)) { res.status(204).end(); return; }
    const day = dayFmt.format(new Date());
    const v = createHash('sha256').update(`${config.jwtSecret}|visit|${day}|${req.ip ?? ''}|${ua}`).digest('hex').slice(0, 32);
    const returning = (req.body as { returning?: unknown } | undefined)?.returning === true;
      await SiteVisit.updateOne(
        { day, v },
        { $setOnInsert: { createdAt: new Date() }, ...(returning ? { $set: { ret: true } } : {}) },
        { upsert: true },
      );
    res.status(204).end();
  }),
);

export default router;
