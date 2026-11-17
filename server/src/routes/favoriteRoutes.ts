import { Router } from 'express';
import { addFavorite, listFavorites, removeFavorite } from '../controllers/favoriteController';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', listFavorites);
router.put('/:id', addFavorite);
router.delete('/:id', removeFavorite);
export default router;
