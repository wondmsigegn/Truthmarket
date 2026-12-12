import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  adminEditListing, claimProof, createListing, deleteListing, getProof, getListing, getListings, getAvatar, getStats, getMyStats, lookupLink, setFeatured, updateListingPrice, updateListingStatus, renewListing } from '../controllers/listingController';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth';
import { addGalleryPhoto, getGalleryPhoto, removeGalleryPhoto } from '../controllers/galleryController';
import { requireNotOnHold } from '../middleware/kycMiddleware';

const router = Router();

router.get('/', optionalAuth, getListings);
router.get('/stats', requireAuth, requireAdmin, getStats); // must stay above "/:id"
router.get('/mine/stats', requireAuth, getMyStats);
router.post('/:id/renew', requireAuth, renewListing); // tm-renew // tm-analytics: must stay above "/:id"
router.get('/:id', optionalAuth, getListing);
router.get('/:id/proof', requireAuth, getProof);
router.get('/:id/avatar', getAvatar);
router.get('/:id/gallery/:n', getGalleryPhoto);
router.post('/:id/gallery', requireAuth, addGalleryPhoto);
router.delete('/:id/gallery/:n', requireAuth, removeGalleryPhoto);
router.post('/:id/proof-claimed', requireAuth, claimProof);
// Selling needs a completed National ID + phone check.
// Reading a pasted profile link calls the platform, so it is limited per IP and needs a verified seller.
const lookupLimit = rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many link checks. Wait a minute and try again.' } });
// tm-kyc-at-withdrawal: identity check (KYC) is required only for withdrawals, not for listing.
router.post('/lookup', requireAuth, requireNotOnHold, lookupLimit, lookupLink);
router.post('/', requireAuth, requireNotOnHold, createListing);
router.patch('/:id/status', requireAuth, requireAdmin, updateListingStatus);
router.patch('/:id/featured', requireAuth, requireAdmin, setFeatured);
router.patch('/:id/details', requireAuth, requireAdmin, adminEditListing);
router.patch('/:id/price', requireAuth, updateListingPrice);
router.delete('/:id', requireAuth, requireAdmin, deleteListing);

export default router;
