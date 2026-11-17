import { User } from '../models/User';
import { decryptSecret, hashRecovery, verifyTotp } from './totp';

/**
 * Checks (and consumes) an authenticator code or a recovery code for a user loaded with `+twoFactor`.
 * A used time-step or recovery code can never be accepted twice, even by two parallel requests.
 */
export async function consumeSecondFactor(user: { _id: unknown; twoFactor?: { secretEnc?: string | null; lastStep?: number | null; recoveryHashes?: string[] | null } | null }, code: string): Promise<boolean> {
  const tf = user.twoFactor;
  const step = tf?.secretEnc ? verifyTotp(decryptSecret(tf.secretEnc), code, tf.lastStep ?? 0) : null;
  if (step !== null) {
    const r = await User.updateOne({ _id: user._id, 'twoFactor.lastStep': { $lt: step } }, { $set: { 'twoFactor.lastStep': step } });
    return (r.modifiedCount ?? 0) === 1;
  }
  const h = hashRecovery(code);
  if ((tf?.recoveryHashes ?? []).includes(h)) {
    const r = await User.updateOne({ _id: user._id, 'twoFactor.recoveryHashes': h }, { $pull: { 'twoFactor.recoveryHashes': h } });
    return (r.modifiedCount ?? 0) === 1;
  }
  return false;
}
