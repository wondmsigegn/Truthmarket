import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, me, register, twoFactorDisable, twoFactorEnable, twoFactorSetup } from '../controllers/authController';
import { activity, signOutEverywhere } from '../controllers/sessionController';
import { changePassword, forgotPassword, resetPassword } from '../controllers/passwordController';
import { requireAuth } from '../middleware/auth';
import { googleConfig, googleLogin } from '../controllers/googleAuthController';

const router = Router();

// Slows down password guessing and mass sign ups from one address.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in a few minutes.' },
});

router.post('/register', limiter, register);
router.post('/login', limiter, login);
router.get('/google/config', googleConfig);
router.post('/google', limiter, googleLogin);
router.get('/me', requireAuth, me);
router.post('/forgot', limiter, forgotPassword);
router.post('/reset', limiter, resetPassword);
router.post('/change-password', requireAuth, limiter, changePassword);
router.get('/activity', requireAuth, activity);
router.post('/signout-all', requireAuth, limiter, signOutEverywhere);
router.post('/2fa/setup', requireAuth, limiter, twoFactorSetup);
router.post('/2fa/enable', requireAuth, limiter, twoFactorEnable);
router.post('/2fa/disable', requireAuth, limiter, twoFactorDisable);

export default router;
