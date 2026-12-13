import { Request } from 'express';
import { LoginEvent } from '../models/LoginEvent';

/** "Chrome on Android" style label from a User-Agent. Only a short label is stored. */
export function deviceLabel(ua: string | undefined): string {
  const s = ua ?? '';
  const os = /Android/i.test(s) ? 'Android' : /iPhone|iPad|iOS/i.test(s) ? 'iOS' : /Windows/i.test(s) ? 'Windows' : /Mac OS X|Macintosh/i.test(s) ? 'Mac' : /Linux/i.test(s) ? 'Linux' : 'Unknown device';
  const br = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

/** Best effort: a failed log write never blocks logging in. */
export async function recordActivity(req: Pick<Request, 'ip' | 'headers'>, userId: unknown, kind: 'login' | 'failed' | 'password_reset' | 'password_change' | 'signout_all'): Promise<void> {
  try {
    await LoginEvent.create(<never>{ user: userId, kind, ip: req.ip, device: deviceLabel(req.headers?.['user-agent'] as string | undefined) });
  } catch (e) {
    console.error('Login activity write failed', (e as Error).message);
  }
}
