import { Router } from 'express';
import { addEvidence, create, forOrder, getEvidence, message } from '../controllers/disputeController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.post('/', create);
router.get('/order/:orderId', forOrder);
router.post('/:id/messages', message);
router.post('/:id/evidence', addEvidence); // tm-evidencephotos
router.get('/:id/evidence', getEvidence);

export default router;
