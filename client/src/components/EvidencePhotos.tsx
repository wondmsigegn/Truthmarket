import { useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';

const MAX = 4;
const MAX_CHARS = 90_000; // must stay under the server's 100 KB request limit

/** Shrinks a picture in the browser until it fits (about 70 KB), as a JPEG data URL. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('unreadable')); i.src = url; });
    for (const side of [1000, 800, 640, 480]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('unreadable');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.8, 0.65, 0.5, 0.4]) {
        const d = c.toDataURL('image/jpeg', q);
        if (d.length <= MAX_CHARS) return d;
      }
    }
    throw new Error('toolarge');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// tm-evidencephotos: screenshots for a dispute. Private; only the buyer, the seller and the team can open them.
export default function EvidencePhotos({ disputeId, count, open }: { disputeId: string; count: number; open: boolean }) {
  const { t } = useI18n();
  const [n, setN] = useState(count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState<{ role: string; src: string }[] | null>(null);

  async function load() {
    try {
      const r = (await api(`/disputes/${disputeId}/evidence`)) as unknown as { photos?: { role: string; src: string }[] };
      setPhotos(Array.isArray(r?.photos) ? r.photos : []);
    } catch (e) { setError(errorMessage(e)); }
  }
  async function add(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const photoData = await shrink(file);
      await api(`/disputes/${disputeId}/evidence`, { method: 'POST', body: { photoData } });
      setN((v) => v + 1);
      if (photos) await load();
    } catch (e) {
      const m = (e as Error).message;
      setError(m === 'unreadable' || m === 'toolarge' ? t('This picture could not be read. Try another one.') : errorMessage(e));
    }
    setBusy(false);
  }
  if (n === 0 && !open) return null;
  return (
    <div className="mt-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {n > 0 && (
          <button type="button" onClick={() => (photos ? setPhotos(null) : void load())} className="rounded-full border border-slate-300 px-3 py-1 font-bold hover:bg-slate-100">
            {photos ? t('Hide screenshots') : `${t('View screenshots')} (${n})`}
          </button>
        )}
        {open && n < MAX && (
          <label className={`cursor-pointer rounded-full border border-slate-300 px-3 py-1 font-bold hover:bg-slate-100 ${busy ? 'opacity-50' : ''}`}>
            {t('Add a screenshot')}
            <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {error && <p role="alert" className="mt-1 font-medium text-red-700">{error}</p>}
      {photos && photos.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {photos.map((p, i) => (
            <figure key={i} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <img src={p.src} alt="" className="max-h-56 w-full object-contain" />
              <figcaption className="px-2 py-1 font-semibold text-slate-500">{t(p.role === 'admin' ? 'Truth Market team' : p.role === 'buyer' ? 'Buyer' : 'Seller')}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
