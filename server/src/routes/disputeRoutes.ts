import { Router } from 'express';
import { create, forOrder, message } from '../controllers/disputeController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.post('/', create);
router.get('/order/:orderId', forOrder);
router.post('/:id/messages', message);

export default router;
