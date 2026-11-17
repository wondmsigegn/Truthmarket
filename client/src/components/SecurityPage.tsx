import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, tokenStore } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { qrSvg } from '../lib/qr';

const field =
  'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-60';
const primary = 'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60';

/** Account security: two-step login with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy ...). */
export default function SecurityPage() {
  const { user, refresh } = useAuth();
  const { t } = useI18n();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const on = !!user?.twoFactorEnabled;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const start = () => run(async () => setSetup(await api<{ secret: string; otpauthUrl: string }>('/auth/2fa/setup', { method: 'POST', body: {} })));

  const enable = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: { code } });
      setRecovery(r.recoveryCodes);
      setSetup(null);
      setCode('');
      await refresh();
    });
  };

  const disable = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      await api('/auth/2fa/disable', { method: 'POST', body: { password, code } });
      setPassword('');
      setCode('');
      setRecovery(null);
      await refresh();
    });
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the text is selectable, the user can copy by hand */
    }
  };

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Account security')}</h1>
      <p className="mt-1 text-sm text-slate-600">{t('Two-step login asks for a 6-digit code from your phone after your password, so a stolen password alone cannot open your account.')}</p>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">{t('Two-step login')}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${on ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{on ? t('On') : t('Off')}</span>
        </div>

        {user?.role === 'admin' && !on && (
          <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            {t('Administrator accounts must turn this on before the admin area can be used.')}
          </p>
        )}

        {recovery && (
          <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
            <p className="text-sm font-bold text-emerald-900">{t('Two-step login is on. Save your recovery codes now.')}</p>
            <p className="mt-1 text-xs text-emerald-900">{t('Each code works once if you lose your phone. They are shown only this time.')}</p>
            <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm font-bold tabular-nums">
              {recovery.map((c) => (
                <li key={c} className="rounded-lg bg-white px-2 py-1.5 text-center">{c}</li>
              ))}
            </ul>
            <button type="button" className={`${primary} mt-3`} onClick={() => copy(recovery.join('\n'))}>{copied ? t('Copied') : t('Copy codes')}</button>
          </div>
        )}

        {!on && !setup && (
          <button type="button" className={`${primary} mt-4`} disabled={busy} onClick={start}>{t('Turn on two-step login')}</button>
        )}

        {!on && setup && (
          <form onSubmit={enable} className="mt-4 space-y-4">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
              <li>{t('Open an authenticator app (Google Authenticator, Microsoft Authenticator or Authy) and add a new account.')}</li>
              <li>
                {t('On a computer, scan this code with the app. On a phone, use the button or type the key:')}
                <img alt={t('Setup QR code')} className="mt-2 h-44 w-44 rounded-lg border border-slate-200" src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(setup.otpauthUrl))}`} />
                <p className="mt-2 select-all break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm font-bold tracking-wider">{setup.secret.match(/.{1,4}/g)?.join(' ')}</p>
                <a href={setup.otpauthUrl} className="mt-2 inline-block text-xs font-bold text-blue-700 underline">{t('Open in my authenticator app')}</a>
              </li>
              <li>{t('Type the 6-digit code the app shows.')}</li>
            </ol>
            <label className="block text-sm font-semibold">
              {t('6-digit code')}
              <input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
            </label>
            <button type="submit" className={primary} disabled={busy || code.length !== 6}>{t('Confirm and turn on')}</button>
          </form>
        )}

        {on && (
          <form onSubmit={disable} className="mt-4 space-y-3">
            <p className="text-sm text-slate-600">{t('To turn it off, enter your password and a current code (or a recovery code).')}</p>
            <label className="block text-sm font-semibold">
              {t('Password')}
              <input className={field} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <label className="block text-sm font-semibold">
              {t('Code')}
              <input className={field} autoComplete="one-time-code" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} required />
            </label>
            <button type="submit" className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-60" disabled={busy}>{t('Turn off two-step login')}</button>
          </form>
        )}

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      </section>

      <ChangePassword />
      <SignInActivity />

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
        <h2 className="font-bold">{t('Stay safe')}</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>{t('Never share your password, OTP codes or authenticator codes with anyone, including people who say they work for Truth Market.')}</li>
          <li>{t('Pay only through the Truth Market checkout. Never send money directly to a seller.')}</li>
          <li>{t('After 5 wrong attempts your account pauses logins for 15 minutes.')}</li>
        </ul>
      </section>
    </main>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setDone(false);
    try {
      const r = await api<{ token: string }>('/auth/change-password', { method: 'POST', body: { currentPassword: cur, newPassword: next } });
      tokenStore.set(r.token); // keep this device signed in
      setCur('');
      setNext('');
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">{t('Change password')}</h2>
      <p className="mt-1 text-sm text-slate-600">{t('Changing it signs you out on every other device.')}</p>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="block text-sm font-semibold">
          {t('Current password')}
          <input className={field} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
        </label>
        <label className="block text-sm font-semibold">
          {t('New password')}
          <input className={field} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        </label>
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
        {done && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-800">{t('Password changed.')}</p>}
        <button type="submit" className={primary} disabled={busy || !cur || !next}>{t('Change password')}</button>
      </form>
    </section>
  );
}

interface ActivityItem { id: string; at: string; kind: string; ip: string | null; device: string | null }
const KIND_LABEL: Record<string, string> = {
  login: 'Signed in', failed: 'Wrong password', password_reset: 'Password reset', password_change: 'Password changed', signout_all: 'Signed out everywhere',
};

/** The last sign-ins on this account, and one button that ends every login (use it if something looks wrong). */
function SignInActivity() {
  const { t } = useI18n();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<{ items: ActivityItem[] }>('/auth/activity').then((r) => setItems(r.items)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  async function signOutAll() {
    if (!window.confirm(t('Sign out on every device? You stay signed in here.'))) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ token: string }>('/auth/signout-all', { method: 'POST', body: {} });
      tokenStore.set(r.token);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">{t('Recent sign-ins')}</h2>
      <p className="mt-1 text-sm text-slate-600">{t('If you see a sign-in you do not recognise, change your password and sign out everywhere.')}</p>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">{t('Nothing here.')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2">
              <span className={i.kind === 'failed' ? 'font-semibold text-red-700' : 'font-semibold'}>{t(KIND_LABEL[i.kind] ?? i.kind)}</span>
              <span className="text-xs text-slate-500">{[i.device, i.ip, new Date(i.at).toLocaleString()].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      <button type="button" onClick={signOutAll} disabled={busy} className="mt-4 rounded-xl border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-60">{t('Sign out everywhere')}</button>
    </section>
  );
}
