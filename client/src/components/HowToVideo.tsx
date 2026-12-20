import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

const HIDE_KEY = 'tm_howto_hidden';

function isHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function hideForever(): void {
  try {
    localStorage.setItem(HIDE_KEY, '1');
  } catch {
    /* storage can be blocked; the card then simply shows again next visit */
  }
}

/**
 * "How to use" video. Loads only after the visitor taps play.
 * compact = the small card on the Market page, which the visitor can dismiss.
 */
export default function HowToVideo({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const [play, setPlay] = useState(false);
  const [hidden, setHidden] = useState<boolean>(() => compact && isHidden());
  if (hidden) return null;
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-200 ${compact ? 'mb-3' : 'mt-5'}`}
    >
      {play ? (
        <video
          src="/how-to-use.mp4"
          controls
          autoPlay
          playsInline
          className="mx-auto block max-h-[70vh] w-full bg-black"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlay(true)}
          className={`flex w-full items-center gap-3 text-left font-bold hover:bg-slate-50 ${compact ? 'p-3 pr-10' : 'p-4'}`}
        >
          <span
            aria-hidden="true"
            className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-emerald-500 text-xl text-white"
          >
            ▶
          </span>
          <span>
            {t('Watch the 48-second video')}
            <span className="block text-sm font-normal text-slate-500">
              {t('Silent, with captions. Shows how buying and selling works.')}
            </span>
          </span>
        </button>
      )}
      {compact && !play && (
        <button
          type="button"
          aria-label={t('Close')}
          onClick={() => {
            hideForever();
            setHidden(true);
          }}
          className="absolute right-2 top-2 rounded-full px-2 text-slate-400 hover:text-slate-700"
        >
          ✕
        </button>
      )}
    </div>
  );
}
