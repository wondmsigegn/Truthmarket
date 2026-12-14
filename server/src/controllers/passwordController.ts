import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'crypto';
import { Request, Response } from 'express';
import { z } from 'zod';
import { signToken } from '../middleware/auth';
import { User } from '../models/User';
import { audit } from '../services/audit';
import { hashOtp, safeEqualHex } from '../services/kycCrypto';
import { recordActivity } from '../services/loginActivity';
import { sentLog } from '../services/notify';
import { consumeSecondFactor } from '../services/secondFactor';
import { sendSms } from '../services/sms';
import { ApiError, asyncHandler } from '../utils/http';
import { passwordProblem } from '../utils/passwordPolicy';

const TTL_MS = 10 * 60_000;
const RESEND_MS = 60_000;
const MAX_ATTEMPTS = 5;
const input = (code: string) => `pwreset:${code}`; // keeps these codes apart from the ID-check and withdrawal codes
const GENERIC = { ok: true, message: 'If an account with that email exists, a 6-digit code was sent to its phone.' };

/** POST /api/auth/forgot { email }  Always answers the same, so nobody can use it to learn which emails have accounts. */
export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(120) }).parse(req.body);
  const user = await User.findOne({ email }).select('phone +passwordReset');
  if (user) {
    const last = user.passwordReset?.lastSentAt?.getTime() ?? 0;
    if (Date.now() - last >= RESEND_MS) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const salt = randomBytes(16).toString('hex');
      // Guarded by lastSentAt so two simultaneous requests cannot both send.
      const claimed = await User.findOneAndUpdate(
        { _id: user._id, $or: [{ 'passwordReset.lastSentAt': { $exists: false } }, { 'passwordReset.lastSentAt': { $lte: new Date(Date.now() - RESEND_MS) } }] },
        { $set: { passwordReset: { hash: hashOtp(String(user._id), salt, input(code)), salt, expiresAt: new Date(Date.now() + TTL_MS), attempts: 0, lastSentAt: new Date() } } },
      );
      if (claimed) {
        const text = `Truth Market: code ${code} resets your password. Valid 10 minutes. Never share it. / የይለፍ ቃል መቀየሪያ ኮድዎ ${code} ነው። ለ10 ደቂቃ ይሰራል። ለማንም አያጋሩ።`;
        if (process.env.NODE_ENV === 'test') sentLog.push({ channel: 'sms', to: user.phone, text });
        try {
          await sendSms(user.phone, text);
        } catch (e) {
          console.error('Password reset SMS failed', (e as Error).message);
        }
      }
    }
  }
  res.json(GENERIC);
});

/**
 * POST /api/auth/reset { email, code, newPassword, twoFactorCode? }
 * The SMS code is checked (5 tries, single use, 10 minutes). An account with two-step login on ALSO needs an authenticator or
 * recovery code, so a stolen or SIM-swapped phone alone cannot take it over. Success ends every older login.
 */
export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const b = z.object({
    email: z.string().trim().toLowerCase().email().max(120),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits'),
    newPassword: z.string().max(128),
    twoFactorCode: z.string().trim().max(20).optional(),
  }).parse(req.body);
  const bad = new ApiError(400, 'That code is not correct or has expired');
  const user = await User.findOneAndUpdate(
    { email: b.email, 'passwordReset.attempts': { $lt: MAX_ATTEMPTS } },
    { $inc: { 'passwordReset.attempts': 1 } },
    { returnDocument: 'after' },
  ).select('+passwordReset +twoFactor');
  const pr = user?.passwordReset;
  if (!user || !pr?.hash || !pr.salt || !pr.expiresAt || pr.expiresAt.getTime() < Date.now()) throw bad;
  if (!safeEqualHex(pr.hash, hashOtp(String(user._id), pr.salt, input(b.code)))) throw bad;

  const problem = passwordProblem(b.newPassword, b.email);
  if (problem) throw new ApiError(400, problem);
  if (user.twoFactorEnabled) {
    if (!b.twoFactorCode) throw new ApiError(401, 'Enter the code from your authenticator app (or a recovery code)', { twoFactorRequired: true });
    if (!(await consumeSecondFactor(user, b.twoFactorCode))) throw new ApiError(401, 'That authenticator code is not correct or was already used', { twoFactorRequired: true });
  }
  const passwordHash = await bcrypt.hash(b.newPassword, 12);
  // Burn the SMS code in the same step that changes the password: it works once.
  const done = await User.findOneAndUpdate(
    { _id: user._id, 'passwordReset.hash': pr.hash },
    { $set: { passwordHash, passwordChangedAt: new Date(), loginFailures: 0 }, $unset: { passwordReset: 1, loginLockUntil: 1 } },
  );
  if (!done) throw bad;
  await audit({ actorId: String(user._id), role: user.role }, { action: 'auth.password.reset', targetType: 'user', targetId: user._id });
  await recordActivity(req, user._id, 'password_reset');
  res.json({ ok: true });
});

/** POST /api/auth/change-password { currentPassword, newPassword }  Logged in. Ends every older login, including stolen ones. */
export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const b = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().max(128) }).parse(req.body);
  const user = await User.findById(req.user!.id).select('+passwordHash');
  if (!user) throw new ApiError(401, 'Please log in to continue');
  if (!(await bcrypt.compare(b.currentPassword, user.passwordHash))) throw new ApiError(401, 'Your current password is not correct');
  const problem = passwordProblem(b.newPassword, user.email);
  if (problem) throw new ApiError(400, problem);
  if (await bcrypt.compare(b.newPassword, user.passwordHash)) throw new ApiError(400, 'Choose a password you have not used just now');
  await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(b.newPassword, 12), passwordChangedAt: new Date() } });
  await recordActivity(req, user._id, 'password_change');
  await audit(req, { action: 'auth.password.change', targetType: 'user', targetId: user._id });
  // This device gets a fresh login; every older one (other devices, a thief's copy) is ended.
  res.json({ ok: true, token: signToken(String(user._id)), message: 'Password changed. Your other devices were signed out.' });
});
