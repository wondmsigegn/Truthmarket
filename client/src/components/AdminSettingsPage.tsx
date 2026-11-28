import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';

/* tm-settings: a read-only picture of how the server is set up. Values are changed in Render (environment) or in Commission & Revenue. No secret is ever shown. */

interface Status {
  payments: { mode: 'demo' | 'test' | 'live'; chapaKeySet: boolean; webhookSecretSet: boolean; autoPayouts: boolean; autoRefunds: boolean };
  rates: { sellerCommissionRate: number; buyerFeeRate: number };
  listings: { autoApprove: boolean; dailyLimit: number; reportAutoHideAt: number };
  escrow: { inspectionHours: number; pendingMinutes: number; autoRelease: 'off' | 'safe'; autoReleaseMaxETB: number };
  security: { adminTwoFactorRequired: boolean; kycAutoApprove: boolean };
  payouts: { minWithdrawalETB: number; newAccountHoldHours: number };
  messaging: { smsProvider: string; notifySms: boolean; emailProvider: string; telegramBot: boolean };
  assistant: { on: boolean };
  isProd: boolean;
}

function Pill({ on, good = true }: { on: boolean; good?: boolean }) {
  const { t } = useI18n();
  const ok = on === good; // "good" says which state is the healthy one
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${ok ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'}`}>
      <span aria-hidden="true">{on ? '●' : '○'}</span>
      {on ? t('On') : t('Off')}
    </span>
  );
}

function Row({ label, env, children }: { label: string; env?: string; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 border-t border-slate-200 py-2.5 first:border-t-0">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {env && <span className="block font-mono text-[11px] text-slate-500">{env}</span>}
      </span>
      <span className="shrink-0 text-sm font-extrabold tabular-nums">{children}</span>
    </li>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-extrabold">{title}</h2>
      <ul className="mt-2">{children}</ul>
    </section>
  );
}

const pct = (r: number) => `${Math.round(r * 10000) / 100}%`;

export default function AdminSettingsPage() {
  const { t } = useI18n();
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api<Status>('/admin/settings/status').then((d) => live && setS(d)).catch((e) => live && setError(errorMessage(e)));
    return () => { live = false; };
  }, []);

  if (error) return <main className="mx-auto w-full max-w-4xl px-4 py-8"><p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p></main>;
  if (!s) return <main className="mx-auto w-full max-w-4xl px-4 py-8"><p className="text-sm text-slate-500">{t('Loading...')}</p></main>;

  // Things worth a look. Each one is a plain fact about this server, nothing guessed.
  const warn: string[] = [];
  const info: string[] = [];
  if (s.payments.mode === 'demo') warn.push(t('Payments are switched off: no Chapa key is set.'));
  if (s.payments.mode === 'test') info.push(t('Payments are in TEST mode: no real money moves.'));
  if (s.payments.mode !== 'demo' && !s.payments.webhookSecretSet) warn.push(t('The Chapa webhook secret is not set.'));
  if (s.messaging.smsProvider === 'console') warn.push(t('SMS codes are only printed in the server log, so users do not receive them.'));
  if (s.messaging.emailProvider === 'console') info.push(t('Emails are not sent (no email provider).'));
  if (s.security.kycAutoApprove) warn.push(t('ID checks are approved automatically. Nobody compares the photo with the person.'));
  if (s.isProd && !s.security.adminTwoFactorRequired) warn.push(t('Two-step login is not required for admins.'));
  if (!s.messaging.telegramBot) info.push(t('The Telegram admin bot is not set up.'));

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('Settings')}</h1>
      <p className="text-sm text-slate-600">{t('How this server is set up. Read-only: values are changed in Render (Environment) and no secret is shown here.')}</p>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={t('Needs attention')}>
        <h2 className="text-sm font-extrabold">{t('Needs attention')}</h2>
        {warn.length + info.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">{t('Nothing needs attention.')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-sm">
            {warn.map((w) => <li key={w} className="flex gap-2"><span aria-hidden="true" className="text-amber-600">▲</span><span><span className="sr-only">{t('Warning')}: </span>{w}</span></li>)}
            {info.map((w) => <li key={w} className="flex gap-2 text-slate-600"><span aria-hidden="true" className="text-[var(--blue-text)]">●</span><span>{w}</span></li>)}
          </ul>
        )}
      </section>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Card title={t('Payments')}>
          <Row label={t('Mode')}>{s.payments.mode === 'live' ? t('Live') : s.payments.mode === 'test' ? t('Test') : t('Off')}</Row>
          <Row label={t('Chapa key')} env="CHAPA_SECRET_KEY"><Pill on={s.payments.chapaKeySet} /></Row>
          <Row label={t('Webhook secret')} env="CHAPA_WEBHOOK_SECRET"><Pill on={s.payments.webhookSecretSet} /></Row>
          <Row label={t('Automatic seller payouts')} env="AUTO_PAYOUTS"><Pill on={s.payments.autoPayouts} good={false} /></Row>
          <Row label={t('Automatic buyer refunds')} env="AUTO_REFUNDS"><Pill on={s.payments.autoRefunds} good={false} /></Row>
        </Card>

        <Card title={t('Commission')}>
          <Row label={t('Seller commission')}>{pct(s.rates.sellerCommissionRate)}</Row>
          <Row label={t('Buyer fee')}>{pct(s.rates.buyerFeeRate)}</Row>
          <li className="border-t border-slate-200 pt-3">
            <Link to="/admin/revenue" className="inline-block rounded-lg border border-[var(--blue)] px-3 py-1.5 text-xs font-extrabold text-[var(--blue-text)] hover:bg-[var(--blue-soft)]">{t('Change rates')} →</Link>
          </li>
        </Card>

        <Card title={t('Listings')}>
          <Row label={t('Go live without review')} env="LISTING_AUTO_APPROVE"><Pill on={s.listings.autoApprove} good={false} /></Row>
          <Row label={t('New listings per seller per day')} env="LISTING_DAILY_LIMIT">{s.listings.dailyLimit}</Row>
          <Row label={t('Reports that hide a listing')} env="REPORT_AUTO_HIDE">{s.listings.reportAutoHideAt}</Row>
        </Card>

        <Card title={t('Escrow')}>
          <Row label={t('Inspection window')} env="INSPECTION_HOURS">{s.escrow.inspectionHours} {t('hours')}</Row>
          <Row label={t('Unpaid order is kept for')} env="PENDING_PAYMENT_MINUTES">{s.escrow.pendingMinutes} {t('min')}</Row>
          <Row label={t('Automatic release after inspection')} env="AUTO_RELEASE">{s.escrow.autoRelease === 'safe' ? t('Safe orders only') : t('Off (admin decides)')}</Row>
        </Card>

        <Card title={t('Security')}>
          <Row label={t('Two-step login required for admins')} env="ADMIN_2FA_REQUIRED"><Pill on={s.security.adminTwoFactorRequired} /></Row>
          <Row label={t('Automatic ID approval')} env="KYC_AUTO_APPROVE"><Pill on={s.security.kycAutoApprove} good={false} /></Row>
          <Row label={t('Minimum withdrawal')} env="MIN_WITHDRAWAL_ETB">{s.payouts.minWithdrawalETB} ETB</Row>
          <Row label={t('Hold for a new payout account')} env="NEW_ACCOUNT_HOLD_HOURS">{s.payouts.newAccountHoldHours} {t('hours')}</Row>
        </Card>

        <Card title={t('Messages')}>
          <Row label={t('SMS')} env="SMS_PROVIDER">{s.messaging.smsProvider === 'console' ? t('Not sent (log only)') : s.messaging.smsProvider}</Row>
          <Row label={t('SMS about orders')} env="NOTIFY_SMS"><Pill on={s.messaging.notifySms} /></Row>
          <Row label={t('Email')} env="EMAIL_PROVIDER">{s.messaging.emailProvider === 'console' ? t('Not sent (log only)') : s.messaging.emailProvider}</Row>
          <Row label={t('Telegram admin bot')} env="TELEGRAM_BOT_TOKEN"><Pill on={s.messaging.telegramBot} /></Row>
          <Row label={t('AI assistant')} env="ANTHROPIC_API_KEY"><Pill on={s.assistant.on} /></Row>
        </Card>
      </div>
    </main>
  );
}
