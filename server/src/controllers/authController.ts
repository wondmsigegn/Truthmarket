import { audit } from '../services/audit';
import { recordActivity } from '../services/loginActivity';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { z } from 'zod';
import { signToken } from '../middleware/auth';
import { decryptSecret, encryptSecret, hashRecovery, newRecoveryCodes, newSecret, otpauthUrl, verifyTotp } from '../services/totp';
import { User } from '../models/User';
import { ApiError, asyncHandler } from '../utils/http';
import { COMMON_PASSWORDS } from '../utils/passwordPolicy';
import { consumeSecondFactor } from '../services/secondFactor';
import { isEthiopianMobile, normalizePhone } from '../utils/phone';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  phone: z
    .string()
    .transform(normalizePhone)
    .refine(isEthiopianMobile, 'Enter a valid Ethiopian phone number'),
  password: z
    .string()
    .min(8)
    .max(128)
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password needs a letter and a number')
    .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), 'That password is too common. Choose a less guessable one'),
}).refine((b) => b.password.toLowerCase() !== b.email.toLowerCase() && !b.password.toLowerCase().includes(b.email.split('@')[0] || '\u0000'), {
  message: 'Your password must not contain your email name',
  path: ['password'],
});

/** After this many wrong passwords in a row the account pauses logins for LOCK_MINUTES (works across every server and address). */
export const MAX_LOGIN_FAILURES = 5;
export const LOCK_MINUTES = 15;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
  /** 6-digit authenticator code, or a recovery code, when the account has two-step login on. */
  code: z.string().trim().max(20).optional(),
});

export function publicUser(u: {
  _id: unknown; name: string; email: string; phone: string; role: string;
  twoFactorEnabled?: boolean | null; verifiedSeller?: boolean | null; isVerified?: boolean | null; kyc?: { status?: string | null } | null;
}) {
  return {
    id: String(u._id), name: u.name, email: u.email, phone: u.phone, role: u.role,
    verifiedSeller: !!u.verifiedSeller,
    isVerified: !!u.isVerified,
    kycStatus: u.kyc?.status ?? 'none',
    twoFactorEnabled: !!u.twoFactorEnabled,
  };
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const body = registerSchema.parse(req.body);
  if (await User.exists({ email: body.email })) throw new ApiError(409, 'An account with this email already exists');
  const passwordHash = await bcrypt.hash(body.password, 12);
  const user = await User.create({ name: body.name, email: body.email, phone: body.phone, passwordHash });
  res.status(201).json({ token: signToken(String(user._id)), user: publicUser(user) });
});

// Hash used to keep login timing the same when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

async function recordLoginFailure(user: { _id: unknown; loginFailures?: number | null }) {
  const failures = (user.loginFailures ?? 0) + 1;
  if (failures >= MAX_LOGIN_FAILURES) {
    await User.updateOne({ _id: user._id }, { $set: { loginFailures: 0, loginLockUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
    console.warn(`Security: account ${String(user._id)} paused for ${LOCK_MINUTES} minutes after ${MAX_LOGIN_FAILURES} wrong attempts`);
  } else {
    await User.updateOne({ _id: user._id }, { $set: { loginFailures: failures } });
  }
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const body = loginSchema.parse(req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash +loginFailures +loginLockUntil +twoFactor');
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (user?.loginLockUntil && user.loginLockUntil.getTime() > Date.now()) {
    const mins = Math.max(1, Math.ceil((user.loginLockUntil.getTime() - Date.now()) / 60_000));
    throw new ApiError(429, `Too many wrong passwords. This account is paused for about ${mins} minute(s). Try again later.`);
  }
  if (!user || !ok) {
    if (user) {
      await recordLoginFailure(user);
      await recordActivity(req, user._id, 'failed');
    }
    throw new ApiError(401, 'Email or password is not correct');
  }
  if (user.suspended) throw new ApiError(403, 'This account has been suspended. Please contact support.');
  if (user.twoFactorEnabled) {
    const tf = user.twoFactor;
    if (!body.code) throw new ApiError(401, 'Enter the 6-digit code from your authenticator app', { twoFactorRequired: true });
    const accepted = await consumeSecondFactor(user, body.code);
    if (!accepted) {
      await recordLoginFailure(user);
      throw new ApiError(401, 'That code is not correct or was already used', { twoFactorRequired: true });
    }
  }
  await recordActivity(req, user._id, 'login');
  if (user.loginFailures || user.loginLockUntil) await User.updateOne({ _id: user._id }, { $set: { loginFailures: 0 }, $unset: { loginLockUntil: 1 } });
  res.json({ token: signToken(String(user._id)), user: publicUser(user) });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id);
  if (!user) throw new ApiError(401, 'Please log in to continue');
  res.json({ user: publicUser(user) });
});

// ---- Two-step login (authenticator app) ----

/** Step 1: make a secret and show it once. Nothing is switched on until the first correct code in `enable`. */
export const twoFactorSetup = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id).select('+twoFactor');
  if (!user) throw new ApiError(401, 'Please log in to continue');
  if (user.twoFactorEnabled) throw new ApiError(409, 'Two-step login is already on');
  const secret = newSecret();
  await User.updateOne({ _id: user._id }, { $set: { 'twoFactor.pendingSecretEnc': encryptSecret(secret) } });
  res.json({ secret, otpauthUrl: otpauthUrl(user.email, secret) });
});

/** Step 2: the first correct code proves the app is set up. Returns 8 single-use recovery codes, shown only this once. */
export const twoFactorEnable = asyncHandler(async (req: Request, res: Response) => {
  const { code } = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits') }).parse(req.body);
  const user = await User.findById(req.user!.id).select('+twoFactor');
  if (!user) throw new ApiError(401, 'Please log in to continue');
  if (user.twoFactorEnabled) throw new ApiError(409, 'Two-step login is already on');
  const pending = user.twoFactor?.pendingSecretEnc;
  if (!pending) throw new ApiError(400, 'Start the setup first');
  const step = verifyTotp(decryptSecret(pending), code);
  if (step === null) throw new ApiError(400, 'That code is not correct. Check the time on your phone and try again');
  const rc = newRecoveryCodes();
  await User.updateOne(
    { _id: user._id },
    { $set: { twoFactorEnabled: true, twoFactor: { secretEnc: pending, lastStep: step, recoveryHashes: rc.hashes } } },
  );
  await audit(req, { action: 'auth.2fa.enable', targetType: 'user', targetId: user._id });
  res.json({ ok: true, recoveryCodes: rc.plain });
});

/** Turning it off needs the password AND a current code (or a recovery code), so a stolen session cannot remove it. */
export const twoFactorDisable = asyncHandler(async (req: Request, res: Response) => {
  const body = z.object({ password: z.string().min(1).max(128), code: z.string().trim().min(6).max(20) }).parse(req.body);
  const user = await User.findById(req.user!.id).select('+passwordHash +twoFactor');
  if (!user) throw new ApiError(401, 'Please log in to continue');
  if (!user.twoFactorEnabled) throw new ApiError(409, 'Two-step login is already off');
  const okPw = await bcrypt.compare(body.password, user.passwordHash);
  const tf = user.twoFactor;
  const okCode = (tf?.secretEnc && verifyTotp(decryptSecret(tf.secretEnc), body.code, tf.lastStep ?? 0) !== null) || (tf?.recoveryHashes ?? []).includes(hashRecovery(body.code));
  if (!okPw || !okCode) throw new ApiError(401, 'Password or code is not correct');
  await User.updateOne({ _id: user._id }, { $set: { twoFactorEnabled: false }, $unset: { twoFactor: 1 } });
  await audit(req, { action: 'auth.2fa.disable', targetType: 'user', targetId: user._id });
  res.json({ ok: true });
});
