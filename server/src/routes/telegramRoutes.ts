import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { User } from '../models/User';
import { botConfigured, createLinkCode, handleUpdate, secretMatches, unlinkUser } from '../services/telegramBot';
import { ApiError, asyncHandler } from '../utils/http';

const router = Router();

/** Telegram calls this. It is only accepted with the secret header that was given to Telegram at start-up. */
router.post('/webhook', (req, res) => {
  if (!secretMatches(req.headers['x-telegram-bot-api-secret-token'])) return void res.status(401).json({ error: 'No' });
  res.json({ ok: true }); // answer fast; Telegram retries slow replies
  handleUpdate(req.body).catch((e) => console.error('Telegram update failed', (e as Error).message));
});

router.get('/status', requireAuth, asyncHandler(async (req, res) => {
  const u = await User.findById(req.user!.id).select('telegramChatId').lean();
  res.json({ configured: botConfigured(), linked: !!u?.telegramChatId });
}));

router.post('/link-code', requireAuth, asyncHandler(async (req, res) => {
  if (!botConfigured()) throw new ApiError(503, 'The Telegram bot is not set up yet');
  res.json(await createLinkCode(req.user!.id));
}));

router.delete('/', requireAuth, asyncHandler(async (req, res) => {
  await unlinkUser(req.user!.id);
  res.json({ ok: true });
}));

export default router;
