import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** "Install app": appears only when the browser says the site can be installed (Chrome/Edge/Android). Hidden everywhere else. */
export default function InstallButton() {
  const { t } = useI18n();
  const [ev, setEv] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const onInstalled = () => setEv(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!ev) return null;
  return (
    <button
      type="button"
      onClick={async () => { await ev.prompt(); await ev.userChoice.catch(() => undefined); setEv(null); }}
      className="mt-3 rounded-full border border-blue-600 px-4 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50"
    >
      {t('Install the app')}
    </button>
  );
}
