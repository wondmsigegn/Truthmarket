import { Router } from 'express';
import type { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { config } from '../config';
import { Listing } from '../models/Listing';
import { asyncHandler } from '../utils/http';

/**
 * tm-share: GET /s/:id - a tiny public page for link previews (Telegram, WhatsApp, Facebook read the og: tags),
 * which then sends the person on to the real listing. Only LIVE listings; nothing private; no price (it can change).
 */
const router = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const NAMES: Record<string, string> = { telegram: 'Telegram', tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', website: 'Website' };

router.get('/:id', limiter, asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const site = config.clientUrl;
  if (!isValidObjectId(id)) { res.redirect(302, site); return; }
  const l = (await Listing.findById(id).select('+photo status platform handle title subscribers').lean()) as unknown as
    { status?: string; platform?: string; handle?: string; title?: string; subscribers?: number; photo?: unknown } | null;
  if (!l || l.status !== 'active') { res.redirect(302, site); return; }
  const target = `${site}/listing/${id}`;
  const self = `${config.publicApiUrl || site}/s/${id}`;
  const image = l.photo && config.publicApiUrl ? `${config.publicApiUrl}/api/listings/${id}/avatar` : `${site}/icons/icon-512.png`;
  const platform = NAMES[String(l.platform)] ?? 'Account';
  const title = `${platform} ${l.handle ?? ''} - Truth Market`.trim();
  const followers = Number(l.subscribers) > 0 ? ` - ${Number(l.subscribers).toLocaleString('en-US')} followers` : '';
  const desc = `Verified ${platform} account${followers}. Every purchase is protected by escrow, prices in Ethiopian Birr.`;
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:site_name" content="Truth Market">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(self)}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(target)}"></head>
<body><p><a href="${esc(target)}">${esc(title)}</a></p></body></html>`);
}));

export default router;
