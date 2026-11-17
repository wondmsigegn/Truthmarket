import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { listForOrder, receiptImage, uploadReceipt } from '../controllers/receiptController';
import { requireAuth } from '../middleware/auth';

const router = Router();
// The screenshot arrives as a data URL, so this router has its own, larger JSON limit. It is mounted before the global parser.
router.use(express.json({ limit: '6mb' }));

const upload = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? 'anonymous',
  message: { error: 'Too many receipts. Try again later.' },
});

router.post('/', requireAuth, upload, uploadReceipt);
router.get('/order/:orderId', requireAuth, listForOrder);
router.get('/:id/image', requireAuth, receiptImage);

export default router;
