import { Router } from 'express';
import { list, markRead } from '../controllers/notificationController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', list);
router.post('/read', markRead);

export default router;
