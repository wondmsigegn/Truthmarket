// tm-google
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api';
import { useAuth } from './AuthContext';

// tm-nativegoogle
// tm-googlemsg
function tmGoogleMsg(m: string): string {
  return /already exists/i.test(m)
    ? 'This email already has an account. Please log in with your email and password above.'
    : m;
}
type NativeSL = {
  initialize: (o: unknown) => Promise<unknown>;
  login: (o: unknown) => Promise<{ result?: { idToken?: string | null } }>;
};
function tmCap(): { isNativePlatform?: () => boolean; registerPlugin?: (n: string) => unknown } | undefined {
  return (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; registerPlugin?: (n: string) => unknown } }).Capacitor;
}
function tmNative(): boolean {
  const c = tmCap();
  return !!(c && c.isNativePlatform && c.isNativePlatform());
}

interface GoogleId {
  initialize(o: { client_id: string; auto_select?: boolean; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
  disableAutoSelect(): void;
  prompt(): void;
  cancel(): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const input = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20';

/** "Continue with Google". Hidden when the server has no Google client id. The server checks the token; this only passes it on. */
export default function GoogleButton({ onDone }: { onDone: () => void }) {
  const { loginWithGoogle } = useAuth();
  const box = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState('');
  const [cred, setCred] = useState('');
  const [needPhone, setNeedPhone] = useState(false);
  const [needCode, setNeedCode] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nativeId, setNativeId] = useState('');
  const native = tmNative();
  // Google does not allow its sign-in inside Telegram's built-in browser.
  const inTelegram = !!(window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData;

  useEffect(() => {
    api<{ clientId: string }>('/auth/google/config').then((r) => (native ? setNativeId(r.clientId) : setClientId(r.clientId))).catch(() => undefined);
  }, []);

  async function send(credential: string, extra: { phone?: string; code?: string }) {
    setBusy(true);
    setError('');
    try {
      await loginWithGoogle({ credential, ...extra });
      onDone();
    } catch (err) {
      setCred(credential);
      if (err instanceof ApiError && (err.flags as { needsPhone?: boolean } | undefined)?.needsPhone) setNeedPhone(true);
      else if (err instanceof ApiError && err.flags?.twoFactorRequired) setNeedCode(true);
      setError(tmGoogleMsg(errorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!clientId || inTelegram) return undefined;
    let cancelled = false;
    const start = () => {
      if (cancelled || !window.google || !box.current) return;
      // Always let the person choose the account (never sign in silently with the last one).
      window.google.accounts.id.disableAutoSelect();
      window.google.accounts.id.initialize({ client_id: clientId, auto_select: false, callback: (r) => void send(r.credential, {}) });
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'continue_with', width: 320 });
    // tm-onetap: "Continue as <name>" suggestion for accounts already signed in on this device.
    // auto_select is false, so nobody is signed in without tapping.
    window.google.accounts.id.prompt();
    };
    if (window.google) start();
    else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = start;
      document.head.appendChild(s);
    }
    return () => { cancelled = true; window.google?.accounts.id.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  if (!clientId && !nativeId) return null;

  async function nativeLogin() {
    setError('');
    setBusy(true);
    try {
      const c = tmCap();
      // tm-nativegoogle2
      const plugins = (c as unknown as { Plugins?: Record<string, unknown> } | undefined)?.Plugins;
      const SL = ((plugins && plugins.SocialLogin) ||
        (c && c.registerPlugin ? c.registerPlugin('SocialLogin') : undefined)) as NativeSL | undefined;
      if (!SL) throw new Error('Google sign-in plugin is missing in this app build');
      await SL.initialize({ google: { webClientId: nativeId, skipAuthOnlyAuthorizationAfterSignIn: true } });
      const res = await SL.login({ provider: 'google', options: {} });
      const idToken = res?.result?.idToken;
      if (!idToken) throw new Error('Google did not return a token');
      await send(idToken, {});
    } catch (err) {
      setError(tmGoogleMsg(errorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  function again(e: FormEvent) {
    e.preventDefault();
    void send(cred, { phone: needPhone ? phone : undefined, code: needCode ? code : undefined });
  }

  return (
    <div className="mt-5">
      <div className="flex items-center gap-3 text-xs text-slate-500" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-300" />or<span className="h-px flex-1 bg-slate-300" />
      </div>
      {native ? (
        <button
          type="button"
          onClick={() => void nativeLogin()}
          disabled={busy}
          className="mt-3 flex w-full items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 disabled:opacity-60"
          style={{ background: '#ffffff', color: '#1f2937' }} // tm-nativebtn
        >
          Continue with Google
        </button>
      ) : inTelegram ? (
        <p className="mt-3 text-center text-xs text-slate-500">Google sign-in does not work inside Telegram. Use your email and password, or open the site in your browser.</p>
      ) : (
        <div ref={box} className="mt-3 flex justify-center" />
      )}
      {(needPhone || needCode) && (
        <form onSubmit={again} className="mt-3 space-y-3">
          {needPhone && (
            <label className="block text-sm font-semibold">
              Mobile number
              <input className={`${input} mt-1.5 font-normal`} type="tel" placeholder="09XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required />
            </label>
          )}
          {needCode && (
            <label className="block text-sm font-semibold">
              Authenticator code
              <input className={`${input} mt-1.5 font-normal tracking-widest`} inputMode="text" autoComplete="one-time-code" maxLength={20} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} required />
            </label>
          )}
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {busy ? 'Please wait...' : 'Continue'}
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
