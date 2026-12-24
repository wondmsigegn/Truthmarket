import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

const SHARE_URL = 'https://www.truthmarket.dev';

export default function ShareApp() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function share() {
    const text = t('Truth Market - buy and sell social accounts and websites in Ethiopia safely, in birr, with escrow protection. (Beta test, no real money yet.) Try it:');
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: 'Truth Market', text, url: SHARE_URL });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(text + ' ' + SHARE_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Truth Market', text + ' ' + SHARE_URL);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="w-full flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-left"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
        <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />
      </svg>
      <span className="flex-1">
        <span className="block font-medium">{t('Share Truth Market')}</span>
        <span className="block text-sm opacity-70">{copied ? t('Link copied!') : t('Send the app link to your friends')}</span>
      </span>
    </button>
  );
}
