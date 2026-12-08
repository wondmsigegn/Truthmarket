// tm-mypaid
import { Router } from 'express';
import { myPayments } from '../controllers/myPaymentsController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.get('/', requireAuth, myPayments);

export default router;
