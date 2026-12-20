import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

/** "How to use" video on the How it works page. Loads only after the visitor taps play. */
export default function HowToVideo() {
  const { t } = useI18n();
  const [play, setPlay] = useState(false);
  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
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
          className="flex w-full items-center gap-3 p-4 text-left font-bold hover:bg-slate-50"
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
    </div>
  );
}
