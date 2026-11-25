import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { myChat, myUnread, sendMine } from '../controllers/supportController';
import { requireAuth } from '../middleware/auth';

const router = Router();
const send = rateLimit({
  windowMs: 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? 'anonymous',
  message: { error: 'You are writing too fast. Wait a moment.' },
});

router.get('/chat', requireAuth, myChat);
router.get('/unread', requireAuth, myUnread);
router.post('/chat', requireAuth, send, sendMine);

export default router;
