import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { createReport } from '../controllers/reportController';
import { requireAuth } from '../middleware/auth';

const router = Router();
const limiter = rateLimit({ windowMs: 60 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many reports. Try again later.' } });
router.post('/', requireAuth, limiter, createReport);
export default router;
