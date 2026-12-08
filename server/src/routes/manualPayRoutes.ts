// tm-manualpay
import { Router } from 'express';
import { manualOrderInfo, manualStatus } from '../controllers/manualPayController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.get('/status', manualStatus);
router.get('/order/:id', requireAuth, manualOrderInfo);

export default router;
