import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { listChat, sendChat } from '../controllers/orderChatController';
import { requireAuth } from '../middleware/auth';

const router = Router();
const send = rateLimit({
  windowMs: 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? 'anonymous',
  message: { error: 'You are writing too fast. Wait a moment.' },
});

router.get('/:orderId/chat', requireAuth, listChat);
router.post('/:orderId/chat', requireAuth, send, sendChat);

export default router;
