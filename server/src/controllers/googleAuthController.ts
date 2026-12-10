// tm-google
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { Request, Response } from 'express';
import { z } from 'zod';
import { signToken } from '../middleware/auth';
import { User } from '../models/User';
import { verifyGoogleIdToken } from '../services/googleIdToken';
import { recordActivity } from '../services/loginActivity';
import { consumeSecondFactor } from '../services/secondFactor';
import { ApiError, asyncHandler } from '../utils/http';
import { isEthiopianMobile, normalizePhone } from '../utils/phone';
import { publicUser } from './authController';

const body = z.object({
  credential: z.string().min(20).max(4000),
  phone: z.string().trim().max(30).optional(),
  code: z.string().trim().max(20).optional(),
});

/** GET /api/auth/google/config - the public client id (not a secret). Empty = Google sign-in is off. */
export const googleConfig = (_req: Request, res: Response) => { res.json({ clientId: process.env.GOOGLE_CLIENT_ID ?? '' }); };

/**
 * POST /api/auth/google { credential, phone?, code? }
 *  - the token is verified here, with Google's keys;
 *  - a new person must give a mobile number (KYC and codes need it), then the account is created with a random password nobody knows;
 *  - an email that already has a password account is NOT merged automatically (email is not verified on this site): the person logs in with the password;
 *  - two-step login, suspension and the login pause apply exactly as for a password login.
 */
export const googleLogin = asyncHandler(async (req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? '';
  if (!clientId) throw new ApiError(503, 'Google sign-in is not set up');
  const b = body.parse(req.body);
  const g = await verifyGoogleIdToken(b.credential, clientId);
  if (!g) throw new ApiError(401, 'Google sign-in could not be verified. Please try again.');

  const existing = await User.findOne({ googleSub: g.sub }).select('+twoFactor +loginLockUntil');
  if (!existing) {
    if (await User.exists({ email: g.email })) throw new ApiError(409, 'An account with this email already exists. Log in with your email and password.');
    if (!b.phone) throw new ApiError(400, 'Enter your mobile number to finish creating your account', { needsPhone: true });
    const phone = normalizePhone(b.phone);
    if (!isEthiopianMobile(phone)) throw new ApiError(400, 'Enter a valid Ethiopian phone number', { needsPhone: true });
    const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    const created = await User.create({ name: g.name, email: g.email, phone, passwordHash, googleSub: g.sub });
    await recordActivity(req, created._id, 'login');
    return res.status(201).json({ token: signToken(String(created._id)), user: publicUser(created) });
  }

  if (existing.suspended) throw new ApiError(403, 'This account has been suspended. Please contact support.');
  if (existing.loginLockUntil && existing.loginLockUntil.getTime() > Date.now()) {
    throw new ApiError(429, 'This account is paused for a few minutes after too many wrong attempts. Try again later.');
  }
  if (existing.twoFactorEnabled) {
    if (!b.code) throw new ApiError(401, 'Enter the 6-digit code from your authenticator app', { twoFactorRequired: true });
    const accepted = await consumeSecondFactor(existing, b.code);
    if (!accepted) throw new ApiError(401, 'That code is not correct or was already used', { twoFactorRequired: true });
  }
  await recordActivity(req, existing._id, 'login');
  res.json({ token: signToken(String(existing._id)), user: publicUser(existing) });
});
