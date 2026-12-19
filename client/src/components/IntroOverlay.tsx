import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

/**
 * First-visit intro: a short animated walk through how escrow works.
 * Shown once per browser (remembered in localStorage), skippable, and it can be
 * opened again from the footer ("Watch intro again"). No numbers or claims beyond
 * how the platform really behaves.
 */
const KEY = 'tm_intro_seen';

const SLIDES = [
  {
    icon: '🏷️',
    title: 'Welcome to Truth Market',
    text: 'A safe place in Ethiopia to buy and sell social media accounts and websites, with escrow.',
  },
  {
    icon: '🔒',
    title: 'Your money is held safely',
    text: 'The buyer pays through the platform. The money is held, not sent to the seller yet.',
  },
  {
    icon: '📦',
    title: 'Seller hands over, buyer checks',
    text: 'The seller hands over the account. The buyer checks that everything is as described.',
  },
  {
    icon: '✅',
    title: 'Released only when you confirm',
    text: 'Money goes to the seller only after the buyer confirms, never by time alone. If something is wrong, open a dispute and our team reviews it.',
  },
];

function wasSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage can be blocked; the intro then simply shows again next visit */
  }
}

export default function IntroOverlay() {
  const { t } = useI18n();
  const [open, setOpen] = useState<boolean>(() => !wasSeen());
  const [i, setI] = useState(0);

  const close = useCallback(() => {
    markSeen();
    setOpen(false);
  }, []);

  useEffect(() => {
    const show = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener('tm:show-intro', show);
    return () => window.removeEventListener('tm:show-intro', show);
  }, []);

  useEffect(() => {
    if (!open || i >= SLIDES.length - 1) return;
    const id = window.setTimeout(() => setI((n) => Math.min(n + 1, SLIDES.length - 1)), 5000);
    return () => window.clearTimeout(id);
  }, [open, i]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open) return null;
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Welcome to Truth Market')}
      className="fixed inset-0 z-[100] flex items-center justify-center p-5 text-white"
      style={{ background: 'linear-gradient(160deg,#08142e 0%,#0f2a5e 60%,#0b3b2e 100%)' }}
    >
      <style>{`
        @keyframes tmFade{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
        @keyframes tmPop{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
        @keyframes tmRing{0%{transform:scale(.8);opacity:.55}100%{transform:scale(1.7);opacity:0}}
        @keyframes tmBar{from{width:0}to{width:100%}}
        @media (prefers-reduced-motion: reduce){.tm-anim{animation:none!important}}
      `}</style>
      <div className="w-full max-w-sm text-center">
        <div key={i} className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
          <span
            className="tm-anim absolute inset-0 rounded-full border-2 border-emerald-300/70"
            style={{ animation: 'tmRing 1.8s ease-out infinite' }}
          />
          <span
            className="tm-anim absolute inset-0 rounded-full border-2 border-sky-300/60"
            style={{ animation: 'tmRing 1.8s ease-out .9s infinite' }}
          />
          <span
            className="tm-anim flex h-24 w-24 items-center justify-center rounded-full bg-white/10 text-5xl backdrop-blur"
            style={{ animation: 'tmPop .6s ease-out both' }}
          >
            {s.icon}
          </span>
        </div>
        <div key={'t' + i} className="tm-anim" style={{ animation: 'tmFade .5s ease-out both' }}>
          <h2 className="mb-3 text-2xl font-bold">{t(s.title)}</h2>
          <p className="mx-auto min-h-[6.5rem] max-w-xs text-base leading-relaxed text-white/85">{t(s.text)}</p>
        </div>

        <div className="mb-6 mt-4 flex items-center justify-center gap-2" aria-hidden="true">
          {SLIDES.map((_, n) => (
            <span key={n} className="h-1.5 w-8 overflow-hidden rounded-full bg-white/25">
              {n < i && <span className="block h-full w-full bg-emerald-300" />}
              {n === i && (
                <span
                  className="tm-anim block h-full bg-emerald-300"
                  style={{ animation: last ? undefined : 'tmBar 5s linear both', width: last ? '100%' : undefined }}
                />
              )}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={close} className="px-3 py-2 text-sm text-white/75 underline">
            {t('Skip')}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => (last ? close() : setI((n) => n + 1))}
            className="rounded-full bg-emerald-500 px-7 py-3 text-base font-bold text-white shadow-lg active:scale-95"
          >
            {last ? t('Get started') : t('Next')}
          </button>
        </div>
      </div>
    </div>
  );
}
