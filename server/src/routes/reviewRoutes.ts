import { Router } from 'express';
import { createReview, forSeller, mine } from '../controllers/reviewController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.get('/seller/:id', forSeller); // public
router.post('/', requireAuth, createReview);
router.get('/order/:orderId', requireAuth, mine);

export default router;
