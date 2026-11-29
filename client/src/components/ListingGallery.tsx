import { useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
const MAX = 5;
const MAX_CHARS = 90_000; // must stay under the server's 100 KB request limit

/** Shrinks a picture in the browser until it fits (about 70 KB), as a JPEG data URL. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('unreadable')); i.src = url; });
    for (const side of [900, 720, 560, 420]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('unreadable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.78, 0.65, 0.52, 0.4]) {
        const d = c.toDataURL('image/jpeg', q);
        if (d.length <= MAX_CHARS) return d;
      }
    }
    throw new Error('toolarge');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Extra pictures of a listing: a strip of thumbnails (tap to enlarge). The owner or an admin can add up to 5 and remove them. */
export default function ListingGallery({ listingId, count, canEdit, onChange }: { listingId: string; count: number; canEdit: boolean; onChange: (n: number) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [ver, setVer] = useState(0);
  if (count === 0 && !canEdit) return null;

  async function add(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const photoData = await shrink(file);
      const r = await api<{ galleryCount: number }>(`/listings/${listingId}/gallery`, { method: 'POST', body: { photoData } });
      setVer((v) => v + 1); onChange(r.galleryCount);
    } catch (e) {
      setError((e as Error).message === 'unreadable' || (e as Error).message === 'toolarge' ? t('This picture could not be read. Try another one.') : errorMessage(e));
    }
    setBusy(false);
  }
  async function remove(i: number) {
    if (!window.confirm(t('Remove this picture?'))) return;
    setBusy(true); setError('');
    try {
      const r = await api<{ galleryCount: number }>(`/listings/${listingId}/gallery/${i}`, { method: 'DELETE' });
      setVer((v) => v + 1); onChange(r.galleryCount);
    } catch (e) { setError(errorMessage(e)); }
    setBusy(false);
  }
  const src = (i: number) => `${BASE}/listings/${listingId}/gallery/${i}?v=${ver}`;

  return (
    <section aria-label={t('Pictures')} className="mt-5">
      <h2 className="text-lg font-extrabold">{t('Pictures')}</h2>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: count }, (_, i) => (
          <div key={`${i}-${ver}`} className="relative shrink-0">
            <button type="button" onClick={() => setOpen(i)} aria-label={`${t('Picture')} ${i + 1}`}>
              <img src={src(i)} alt="" loading="lazy" className="h-24 w-24 rounded-xl border border-slate-200 object-cover sm:h-28 sm:w-28" />
            </button>
            {canEdit && <button type="button" disabled={busy} onClick={() => remove(i)} aria-label={t('Remove this picture?')} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-red-600 text-xs font-bold text-white">×</button>}
          </div>
        ))}
        {canEdit && count < MAX && (
          <label className={`grid h-24 w-24 shrink-0 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-slate-300 text-center text-xs font-bold text-slate-600 sm:h-28 sm:w-28 ${busy ? 'opacity-50' : ''}`}>
            {busy ? '…' : `+ ${t('Add a picture')}`}
            <input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {error && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
      {open !== null && open < count && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(null)}>
          <img src={src(open)} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
          <button type="button" onClick={() => setOpen(null)} aria-label={t('Close')} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white text-xl font-bold text-black">×</button>
          {count > 1 && <>
            <button type="button" onClick={(e) => { e.stopPropagation(); setOpen((open + count - 1) % count); }} aria-label="‹" className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl font-bold text-black">‹</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % count); }} aria-label="›" className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl font-bold text-black">›</button>
          </>}
        </div>
      )}
    </section>
  );
}
