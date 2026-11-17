import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';

const field =
  'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20';

/** Forgot password: 1) enter your email, 2) enter the 6-digit SMS code and a new password (plus an authenticator code if two-step login is on). */
export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [twoFactor, setTwoFactor] = useState('');
  const [needTwoFactor, setNeedTwoFactor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function send(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/forgot', { method: 'POST', body: { email } });
      setInfo(t('If an account with that email exists, a 6-digit code was sent to its phone.'));
      setStep(2);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/reset', { method: 'POST', body: { email, code, newPassword, twoFactorCode: needTwoFactor ? twoFactor : undefined } });
      navigate('/login', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.flags?.twoFactorRequired) setNeedTwoFactor(true);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Reset your password')}</h1>
      <p className="mt-1 text-sm text-slate-600">{t('We send a 6-digit code by SMS to the phone number on your account.')}</p>

      {step === 1 ? (
        <form onSubmit={send} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold">
            {t('Email')}
            <input className={field} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {busy ? t('Please wait...') : t('Send code')}
          </button>
        </form>
      ) : (
        <form onSubmit={reset} className="mt-6 space-y-4">
          {info && <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">{info}</p>}
          <label className="block text-sm font-semibold">
            {t('6-digit code from the SMS')}
            <input className={`${field} tracking-widest`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
          </label>
          <label className="block text-sm font-semibold">
            {t('New password')}
            <input className={field} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <span className="mt-1 block text-xs font-normal text-slate-500">{t('At least 8 characters with a letter and a number.')}</span>
          </label>
          {needTwoFactor && (
            <label className="block text-sm font-semibold">
              {t('Authenticator code')}
              <input className={`${field} tracking-widest`} autoComplete="one-time-code" maxLength={20} value={twoFactor} onChange={(e) => setTwoFactor(e.target.value)} required />
              <span className="mt-1 block text-xs font-normal text-slate-500">{t('The 6 digits from your authenticator app, or one of your recovery codes.')}</span>
            </label>
          )}
          <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {busy ? t('Please wait...') : t('Change password')}
          </button>
          <button type="button" onClick={() => send()} disabled={busy} className="w-full text-center text-sm font-semibold text-blue-700 hover:underline disabled:opacity-60">
            {t('Send a new code')}
          </button>
        </form>
      )}

      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      <p className="mt-5 text-center text-sm">
        <Link to="/login" className="font-bold text-blue-700 hover:underline">{t('Back to log in')}</Link>
      </p>
    </main>
  );
}
