import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';

export default function NotFoundPage() {
  const { t } = useI18n();
  useEffect(() => {
    const prev = document.title;
    document.title = `404 | Truth Market`;
    return () => { document.title = prev; };
  }, []);
  return (
    <main className="mx-auto w-full max-w-md px-4 py-20 text-center">
      <p className="text-6xl font-extrabold text-blue-600">404</p>
      <h1 className="mt-3 text-xl font-extrabold">{t('This page does not exist')}</h1>
      <p className="mt-1 text-sm text-slate-600">{t('The link may be old or mistyped.')}</p>
      <Link to="/" className="mt-6 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">{t('Back to the marketplace')}</Link>
    </main>
  );
}
