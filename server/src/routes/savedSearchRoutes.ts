import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { createSavedSearch, deleteSavedSearch, listSavedSearches } from '../controllers/savedSearchController';

const router = Router();
router.get('/', requireAuth, listSavedSearches);
router.post('/', requireAuth, createSavedSearch);
router.delete('/:id', requireAuth, deleteSavedSearch);
export default router;
