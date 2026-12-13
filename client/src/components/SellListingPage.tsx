import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import { useAppConfig } from '../lib/config';
import { estimatePrice, estimateWebsitePrice } from '../lib/priceEstimator';
import PlatformIcon from './PlatformIcon';
import {
  CATEGORIES, PLATFORMS, PLATFORM_META, SITE_TYPES, SITE_TYPE_LABEL, SOCIAL_TRANSFER_METHODS, TECH_SUGGESTIONS,
  TRANSFER_META, WEBSITE_TRANSFER_METHODS,
  type Listing, type Platform, type RevenueCurrency, type SiteType, type TransferMethod,
} from '../types';

const field =
  'mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20';

/** Shrinks a chosen picture to a 256x256 JPEG (about 20 KB) so it uploads quickly on a phone. */
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('unreadable'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const ctx = side ? document.createElement('canvas').getContext('2d') : null;
    if (!ctx) throw new Error('unreadable');
    const canvas = ctx.canvas;
    canvas.width = 256;
    canvas.height = 256;
    ctx.fillStyle = '#0B1026';
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* tm-autophoto: takes the profile picture of a pasted account link from the public picture service, in the seller's own browser. */
const PICTURE_SERVICE: Record<string, string> = { telegram: 'telegram', youtube: 'youtube', instagram: 'instagram', tiktok: 'tiktok', facebook: 'facebook' };

async function downloadShrunk(src: string): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(src, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('not found');
    const blob = await res.blob();
    if (!blob.type.startsWith('image/') || blob.size < 200 || blob.size > 5_000_000) throw new Error('not a picture');
    return await shrinkPhoto(new File([blob], 'profile.jpg', { type: blob.type }));
  } finally {
    clearTimeout(timer);
  }
}

/** Tries the public picture service first, then the picture address the server read from the page. Returns '' when none works. */
function dataUrlToFile(d: string): File | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(d);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], 'profile', { type: m[1] });
}

async function fetchProfilePhoto(platform: string, handle: string, pageAvatar?: string, avatarData?: string): Promise<string> {
  // The server already downloaded the picture: use it first (no cross-site problems, never expires).
  const given = avatarData ? dataUrlToFile(avatarData) : null;
  if (given) {
    try {
      return await shrinkPhoto(given);
    } catch {
      /* try the other ways */
    }
  }
  const names = PICTURE_SERVICE[platform];
  const tries: string[] = [];
  const h = handle.replace(/^@/, '');
  if (names && /^[A-Za-z0-9._-]{2,60}$/.test(h)) tries.push(`https://unavatar.io/${names}/${encodeURIComponent(h)}?fallback=false`);
  if (pageAvatar && /^https:\/\//i.test(pageAvatar)) tries.push(pageAvatar);
  for (const src of tries) {
    try {
      return await downloadShrunk(src);
    } catch {
      /* try the next address */
    }
  }
  return '';
}

/** Shrinks a dashboard screenshot to at most 900 px wide and under about 200 KB (JPEG) so it uploads quickly on a phone. */
async function shrinkShot(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('unreadable'));
      i.src = url;
    });
    if (!img.naturalWidth) throw new Error('unreadable');
    const scale = Math.min(1, 900 / img.naturalWidth);
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) throw new Error('unreadable');
    ctx.canvas.width = Math.round(img.naturalWidth * scale);
    ctx.canvas.height = Math.round(img.naturalHeight * scale);
    ctx.fillStyle = '#0B1026';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const q of [0.8, 0.65, 0.5, 0.4, 0.3]) {
      const out = ctx.canvas.toDataURL('image/jpeg', q);
      if (out.length * 0.75 < 200_000) return out;
    }
    throw new Error('too big');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function withPhoto<T extends object>(body: T, photo: string, telegram = '') {
  const b = telegram ? { ...body, telegramUsername: telegram } : body;
  return photo ? { ...b, photoData: photo } : b;
}

interface FormState {
  platform: Platform;
  title: string;
  handle: string;
  telegramUsername: string;
  category: string;
  description: string;
  subscribers: string;
  avgViews: string;
  engagementRate: string;
  ageMonths: string;
  totalLikes: string;
  avgLikes: string; // tm-avglikes
  monetized: boolean;
  priceETB: string;
  transferMethods: TransferMethod[];
  // Website / web app fields
  url: string;
  siteType: SiteType;
  techStack: string[];
  monthlyVisits: string;
  monthlyPageviews: string;
  monthlyRevenue: string;
  revenueCurrency: RevenueCurrency;
  domainAgeMonths: string;
  domainRegistrar: string;
  hostingProvider: string;
  hostingNotes: string;
}

const EMPTY: FormState = {
  platform: 'telegram',
  title: '',
  handle: '',
  telegramUsername: '',
  category: 'news',
  description: '',
  subscribers: '',
  avgViews: '',
  engagementRate: '',
  ageMonths: '',
  totalLikes: '',
  avgLikes: '',
  monetized: false,
  priceETB: '',
  transferMethods: [],
  url: '',
  siteType: 'content_site',
  techStack: [],
  monthlyVisits: '',
  monthlyPageviews: '',
  monthlyRevenue: '',
  revenueCurrency: 'ETB',
  domainAgeMonths: '',
  domainRegistrar: '',
  hostingProvider: '',
  hostingNotes: '',
};

export default function SellListingPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { inspectionHours, usdToEtb } = useAppConfig();
  // tm-kyc-at-withdrawal: only an admin hold blocks listing; the National ID check is required at withdrawal.
  const blocked = user?.kycStatus === 'flagged';
  const [f, setF] = useState<FormState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Listing | null>(null);
  const [proofCode, setProofCode] = useState('');
  const [proofSent, setProofSent] = useState(false);
  const [techInput, setTechInput] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [linkReadUrl, setLinkReadUrl] = useState(''); // the exact link that was read successfully (tm-linkread)
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkMsg, setLinkMsg] = useState('');
  const [linkAvatar, setLinkAvatar] = useState('');
  const [photo, setPhoto] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [stage, setStage] = useState(1);
  const [photoMsg, setPhotoMsg] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const [photoAuto, setPhotoAuto] = useState(false);
  const [shot, setShot] = useState('');
  const [shotMsg, setShotMsg] = useState('');

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const meta = PLATFORM_META[f.platform];
  const isSite = f.platform === 'website';
  const transferOptions = isSite ? WEBSITE_TRANSFER_METHODS : SOCIAL_TRANSFER_METHODS;

  // Social accounts and websites are handed over differently, so changing the type clears the chosen methods.
  function pickPlatform(p: Platform) {
    setF((s) => (s.platform === p ? s : { ...s, platform: p, transferMethods: [] }));
  }
  function addTech(raw: string) {
    const t = raw.trim().slice(0, 30);
    if (!t || f.techStack.length >= 12 || f.techStack.some((x) => x.toLowerCase() === t.toLowerCase())) return setTechInput('');
    set('techStack', [...f.techStack, t]);
    setTechInput('');
  }
  const removeTech = (t: string) => set('techStack', f.techStack.filter((x) => x !== t));

  // Paste a profile link: the platform and username are filled in; for public Telegram channels the numbers and picture too.
  async function readLink() {
    const url = linkInput.trim();
    if (!url) return;
    setLinkBusy(true);
    setLinkMsg('');
    setLinkAvatar('');
    try {
      const r = await api<{ platform: Platform; handle: string; found: boolean; title?: string; avatarUrl?: string; avatarData?: string; subscribers?: number; avgViews?: number; totalLikes?: number; engagementRate?: number; ageMonths?: number; note?: string }>('/listings/lookup', { method: 'POST', body: { url } });
      setF((s) => ({
        ...s,
        platform: r.platform,
        transferMethods: s.platform === r.platform ? s.transferMethods : [],
        handle: r.handle,
        title: r.title ? String(r.title) : s.title,
        subscribers: r.subscribers !== undefined ? String(r.subscribers) : s.subscribers,
        avgViews: r.avgViews !== undefined ? String(r.avgViews) : s.avgViews,
        engagementRate: r.engagementRate !== undefined ? String(r.engagementRate) : s.engagementRate,
        ageMonths: r.ageMonths !== undefined ? String(r.ageMonths) : s.ageMonths,
        totalLikes: r.totalLikes !== undefined ? String(r.totalLikes) : s.totalLikes,
      }));
      setLinkReadUrl(url);
      setLinkAvatar(r.avatarUrl ?? '');
      if (!photo || photoAuto) void autoPhoto(r.platform, r.handle, r.avatarUrl, r.avatarData);
      if (r.found) setLinkMsg(`✓ ${PLATFORM_META[r.platform].label}: ${(r.subscribers ?? 0).toLocaleString('en-US')} ${t('followers read from the platform. We check them again when you submit.')}`);
      else if (r.note === 'manual_numbers') setLinkMsg(t('Platform and username filled in. This platform does not show follower numbers publicly, so type them below.'));
      else setLinkMsg(t('Could not read the page right now. Type the numbers below.'));
    } catch (err) {
      setLinkMsg(errorMessage(err));
    } finally {
      setLinkBusy(false);
    }
  }
  const revenueETB = (Number(f.monthlyRevenue) || 0) * (f.revenueCurrency === 'USD' ? usdToEtb : 1);

  const estimate = useMemo(
    () =>
      f.platform === 'website'
        ? estimateWebsitePrice({
            monthlyVisits: Number(f.monthlyVisits) || 0,
            monthlyRevenueETB: (Number(f.monthlyRevenue) || 0) * (f.revenueCurrency === 'USD' ? usdToEtb : 1),
            domainAgeMonths: Number(f.domainAgeMonths) || 0,
            includesSource: f.transferMethods.includes('source_code'),
          })
        : estimatePrice({
            platform: f.platform,
            subscribers: Number(f.subscribers),
            avgViews: Number(f.avgViews) || 0,
            engagementRate: Number(f.engagementRate) || 0,
            ageMonths: Number(f.ageMonths) || 0,
            monetized: f.monetized,
          }),
    [f.platform, f.subscribers, f.avgViews, f.engagementRate, f.ageMonths, f.monetized, f.monthlyVisits, f.monthlyRevenue, f.revenueCurrency, f.domainAgeMonths, f.transferMethods, usdToEtb],
  );

  const price = Number(f.priceETB);

  function toggleMethod(m: TransferMethod) {
    set('transferMethods', f.transferMethods.includes(m) ? f.transferMethods.filter((x) => x !== m) : [...f.transferMethods, m]);
  }

  // Suggests an engagement rate from the audience and average views when the seller has not typed one.
  function suggestEngagement() {
    const s = Number(f.subscribers);
    const v = Number(f.avgViews);
    if (s > 0 && v >= 0) set('engagementRate', Math.min(100, (v / s) * 100).toFixed(1));
  }

  // Takes the account's own profile picture after a link is read. A picture the seller chose by hand is never replaced.
  async function autoPhoto(platform: string, handle: string, pageAvatar?: string, avatarData?: string) {
    setPhotoMsg('');
    setPhotoNote(t('Getting the profile picture...'));
    const p = await fetchProfilePhoto(platform, handle, pageAvatar, avatarData);
    if (p) {
      setPhoto(p);
      setPhotoAuto(true);
      setPhotoNote(t('Profile picture taken from the account.'));
    } else {
      setPhotoNote(t('The picture could not be taken automatically. Add it yourself below.'));
    }
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoMsg('');
    try {
      setPhoto(await shrinkPhoto(file));
      setPhotoAuto(false);
      setPhotoNote('');
    } catch {
      setPhotoMsg(t('This picture could not be read. Try another one.'));
    }
  }

  async function pickShot(file: File | undefined) {
    if (!file) return;
    setShotMsg('');
    try {
      setShot(await shrinkShot(file));
    } catch {
      setShotMsg(t('This picture could not be read. Try another one.'));
    }
  }

  function goStage(n: number) {
    setError('');
    setStage(n);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* ignore */ }
  }
  function nextFrom(n: number) {
    setError('');
    if (n === 1) {
      if (!isSite && (!linkReadUrl || linkReadUrl !== linkInput.trim())) return setError('Paste the link to your account and press "Read link" first, so we can check it.'); // tm-linkread
      if (!shot) return setError('Upload a screenshot of your channel or account dashboard.');
      if (isSite) {
        if (!f.url.trim()) return setError('Enter the website address, for example example.com.');
        if (f.techStack.length === 0) return setError('Add at least one technology used to build the site.');
        if (f.monthlyVisits === '') return setError('Enter the monthly visits (use 0 if the site is new).');
      }
      if (f.transferMethods.length === 0) return setError('Choose at least one transfer method.');
    }
    if (n === 2 && !(price >= 100)) return setError('Enter an asking price of at least 100 ETB.');
    goStage(n + 1);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (blocked) return setError('Your account is on hold for identity review. Contact support.');
    if (!isSite && (!linkReadUrl || linkReadUrl !== linkInput.trim())) return setError('Paste the link to your account and press "Read link" first, so we can check it.'); // tm-linkread
    if (!agreed) return setError('Tick the box to confirm that you own this and have permission to sell it.');
    if (!shot) return setError('Upload a screenshot of your channel or account dashboard.');
    if (isSite) {
      if (!f.url.trim()) return setError('Enter the website address, for example example.com.');
      if (f.techStack.length === 0) return setError('Add at least one technology used to build the site.');
      if (f.monthlyVisits === '') return setError('Enter the monthly visits (use 0 if the site is new).');
    }
    if (f.transferMethods.length === 0) return setError('Choose at least one transfer method.');
    if (!(price >= 100)) return setError('Enter an asking price of at least 100 ETB.');
    if (!/^@?[A-Za-z0-9_]{5,32}$/.test(f.telegramUsername.trim())) return setError('Enter your Telegram username, for example @yourname, so buyers and support can reach you.');
    setBusy(true);
    try {
      const r = await api<{ listing: Listing; proofCode?: string }>('/listings', {
        method: 'POST',
        body: withPhoto(isSite
          ? {
              platform: f.platform,
              title: f.title,
              category: f.category,
              description: f.description,
              priceETB: Math.round(price),
              transferMethods: f.transferMethods,
              website: {
                url: f.url.trim(),
                siteType: f.siteType,
                techStack: f.techStack,
                monthlyVisits: Math.round(Number(f.monthlyVisits)),
                monthlyPageviews: Math.round(Number(f.monthlyPageviews) || 0),
                monthlyRevenue: Number(f.monthlyRevenue) || 0,
                revenueCurrency: f.revenueCurrency,
                domainAgeMonths: Math.round(Number(f.domainAgeMonths) || 0),
                domainRegistrar: f.domainRegistrar.trim(),
                hostingProvider: f.hostingProvider.trim(),
                hostingNotes: f.hostingNotes.trim(),
              },
            }
          : {
              platform: f.platform,
              title: f.title,
              handle: f.handle,
              category: f.category,
              description: f.description,
              subscribers: Math.round(Number(f.subscribers)),
              avgViews: Math.round(Number(f.avgViews)),
              engagementRate: Number(f.engagementRate),
              ageMonths: Math.round(Number(f.ageMonths) || 0),
              monetized: f.monetized,
              ...((f.platform === 'tiktok' || f.platform === 'facebook') && Number(f.totalLikes) > 0 ? { totalLikes: Math.round(Number(f.totalLikes)) } : {}),
              ...(f.platform === 'instagram' && Number(f.avgLikes) > 0 ? { avgLikes: Math.round(Number(f.avgLikes)) } : {}),
              priceETB: Math.round(price),
              transferMethods: f.transferMethods,
            }, photo, f.telegramUsername.trim()),
      });
      if (shot) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try { await api(`/listing-screenshots/${r.listing._id}`, { method: 'POST', body: { data: shot } }); break; } catch { /* tried twice; the team can ask for it again */ }
        }
      }
      setCreated(r.listing);
      setProofCode(r.proofCode ?? '');
      setProofSent(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700" aria-hidden="true">
          ✓
        </div>
        <h1 className="mt-4 text-2xl font-extrabold">{created.status === 'active' ? t('Your listing is live') : t('Your listing was received')}</h1>
        <p className="mt-2 text-slate-600">
          <strong>{created.title}</strong>{' '}
          {created.status === 'active'
            ? t('is now published in the marketplace. Buyers can see it and order it right away.')
            : t('is waiting for our team to review it. It is not in the marketplace yet. You can follow its status in My channels and change the price while you wait.')}
        </p>
        {proofCode && (
          <section className="mt-6 rounded-2xl border-[1.5px] border-blue-600 bg-blue-50 p-4 text-left text-sm text-slate-800">
            <h2 className="font-extrabold">{t('Prove you own it (get the Verified badge)')}</h2>
            <p className="mt-1">
              {created.platform === 'website'
                ? t('Put this code in your site: a text line in the footer, or a page at /truth-market.txt containing only the code.')
                : t('Put this code in the bio / description of the account, for example as "TM-XXXXXX". You can remove it after approval.')}
            </p>
            <p className="mt-3 select-all rounded-lg bg-white px-3 py-2 text-center font-mono text-xl font-extrabold tracking-widest">{proofCode}</p>
            <p className="mt-2 text-xs text-slate-600">{t('Our team checks it and then adds the Verified badge, which helps buyers trust you. Only you and our team can see this code.')}</p>
            <button
              type="button"
              disabled={proofSent}
              onClick={async () => { try { await api(`/listings/${created._id}/proof-claimed`, { method: 'POST', body: {} }); setProofSent(true); } catch { /* the admin can still check it */ } }}
              className="mt-3 w-full rounded-xl bg-blue-600 px-4 py-2.5 font-bold text-white hover:bg-blue-700 disabled:bg-emerald-600"
            >
              {proofSent ? `✓ ${t('We will check it')}` : t('I put the code there')}
            </button>
          </section>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <button onClick={() => { setCreated(null); setF(EMPTY); setPhoto(''); setShot(''); }} className="rounded-xl border-2 border-slate-900 px-5 py-2.5 text-sm font-bold hover:bg-slate-900 hover:text-white">
            List another
          </button>
          <Link to="/" className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">
            Back to marketplace
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link to="/my-listings" className="mb-3 inline-flex min-h-11 items-center rounded-2xl border-2 border-[var(--blue)] px-4 text-sm font-extrabold text-[var(--blue-text)]">{t('My channels')} →</Link>
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('Sell a channel, account or website')}</h1>
      <p className="mt-1 hidden text-sm text-slate-600 sm:block">The buyer pays through Chapa and your money is locked in escrow for you. It is released when the buyer confirms, or automatically {inspectionHours} hours after you hand over the account if there is no problem.</p>


      {blocked && (
        <div role="alert" className="mt-5 rounded-2xl border-[1.5px] border-amber-400 bg-amber-100 p-4 text-amber-900">
          {user?.kycStatus === 'flagged' ? (
            <>
              <p className="font-extrabold">{t('Your account is on hold')}</p>
              <p className="mt-1 text-sm">{t('Selling is blocked until our team finishes the identity review. You can still browse and buy.')}</p>
            </>
          ) : user?.kycStatus === 'pending_review' ? (
            <>
              <p className="font-extrabold">{t('Your ID is being reviewed')}</p>
              <p className="mt-1 text-sm">{t('You can list as soon as the review is finished.')}</p>
            </>
          ) : (
            <>
              <p className="font-extrabold">{t('Verify your identity to sell')}</p>
              <p className="mt-1 text-sm">
                {t('Every seller shows a National ID, confirms the phone number linked to it and enters an SMS code. This protects buyers from fraud.')}
              </p>
              <Link to="/verify" className="mt-3 inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
                {user?.kycStatus === 'none' ? t('Start verification') : t('Continue verification')}
              </Link>
            </>
          )}
        </div>
      )}

      <form onSubmit={submit} className="mt-6 space-y-6" noValidate>
        <div>
          <label className="block text-sm font-semibold">{t('Your Telegram username')}</label>
          <input
            className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2"
            value={f.telegramUsername}
            onChange={(e) => set('telegramUsername', e.target.value)}
            placeholder="@yourname"
            autoComplete="off"
          />
          <p className="mt-1 text-xs opacity-70">{t('Buyers and support use it to reach you. The name on your account must match your National ID, or your withdrawal will fail.')}</p>
        </div>
        <ol className="grid grid-cols-3 gap-2" aria-label={t('Steps')}>
          {[t('Details'), t('Pricing'), t('Confirm')].map((label, i) => (
            <li key={label}>
              <button
                type="button"
                disabled={i + 1 > stage}
                onClick={() => goStage(i + 1)}
                aria-current={stage === i + 1 ? 'step' : undefined}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-2 py-2.5 text-xs font-extrabold transition sm:text-sm ${stage === i + 1 ? 'border-[var(--blue)] bg-[var(--blue)] !text-white dark:!text-[#050505]' : 'border-slate-200 bg-white text-slate-500'}`}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--gold)] text-xs text-[var(--gold-ink)]">{stage > i + 1 ? '✓' : i + 1}</span>
                <span className="truncate">{label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className={stage === 1 ? 'space-y-6' : 'hidden'}>
        <section className="tm-step rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="shot-title">
          <h2 id="shot-title" className="inline-flex items-center gap-2 rounded-full border border-teal-500/50 bg-teal-500/10 px-4 py-1.5 text-sm font-extrabold text-teal-600">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z" /></svg>
            {t('Dashboard screenshot')} *
          </h2>
          <p className="mt-3 rounded-2xl border border-teal-500/30 bg-teal-500/5 p-3 text-sm text-slate-700">
            {t('Upload a screenshot of your channel or account dashboard showing your logo, followers, views and other stats. Our team uses it to verify your listing. Do not crop anything.')}
          </p>
          <p className="mt-2 text-xs text-slate-500">{t('Only our team can see this screenshot.')}</p>
          <label className="mx-auto mt-4 block w-full max-w-[220px] cursor-pointer">
            <span className="relative block aspect-[9/19] overflow-hidden rounded-[2.2rem] border-4 border-teal-700/70 bg-black p-2">
              <span className="absolute left-1/2 top-2 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-black" aria-hidden="true" />
              <span className="grid h-full w-full place-items-center overflow-hidden rounded-[1.6rem] border-2 border-dashed border-teal-500/60 bg-slate-900/60">
                {shot ? (
                  <img src={shot} alt="" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-center text-sm font-bold text-teal-400">
                    <span className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-2xl border border-teal-500/50 bg-teal-500/10">
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z" /></svg>
                    </span>
                    {t('Tap to upload')}
                  </span>
                )}
              </span>
            </span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pickShot(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {shot && <button type="button" onClick={() => setShot('')} className="mx-auto mt-2 block text-xs font-bold text-red-600">{t('Remove')}</button>}
          {shotMsg && <p role="status" className="mt-2 text-center text-xs font-semibold text-red-600">{shotMsg}</p>}
        </section>
        <fieldset className="tm-step rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <legend className="text-xs font-extrabold uppercase tracking-widest text-slate-500">{t('Select platform')}</legend>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PLATFORMS.map((p) => (
              <label key={p} className={`cursor-pointer rounded-2xl border px-1 py-3 text-center text-xs font-bold transition ${f.platform === p ? 'border-blue-600 bg-blue-50 text-slate-900 ring-2 ring-blue-600' : 'border-slate-300 hover:border-blue-600'}`}>
                <input type="radio" name="platform" value={p} checked={f.platform === p} onChange={() => pickPlatform(p)} className="sr-only" />
                <span className="flex flex-col items-center gap-1.5">
                  <PlatformIcon platform={p} />
                  {t(PLATFORM_META[p].label)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section className="tm-step space-y-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold uppercase tracking-wide">{t('Channel information')}</h2>
              <p className="text-xs text-slate-600">{t('Paste your link, add a picture and the details buyers need')}</p>
            </div>
            <span className="shrink-0 rounded-full border border-blue-600 px-3 py-1 text-xs font-extrabold tracking-widest text-blue-700">{t('STEP 01')}</span>
          </div>
        <section className="rounded-2xl border border-slate-300 bg-slate-50 p-4">
          <label className="text-sm font-bold">
            {t('Paste the link to your account')} <span className="text-red-500" aria-hidden="true">*</span>
            <div className="mt-1.5 flex gap-2">
              <input
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void readLink(); } }}
                maxLength={300}
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://t.me/my_channel"
              />
              <button type="button" onClick={() => void readLink()} disabled={linkBusy || !linkInput.trim()} className="shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {linkBusy ? t('Reading...') : t('Read link')}
              </button>
            </div>
          </label>
          {linkAvatar && <img src={linkAvatar} alt="" referrerPolicy="no-referrer" className="mt-3 h-14 w-14 rounded-2xl border border-slate-200 object-cover" />}
          {linkMsg && <p role="status" className="mt-2 text-xs font-semibold text-slate-600">{linkMsg}</p>}
        </section>


        <section className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
          {photo ? (
            <img src={photo} alt="" className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover" />
          ) : (
            <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-slate-100 text-2xl">📷</span>
          )}
          <div className="min-w-0 flex-1 text-sm">
            <label className="block cursor-pointer font-bold text-blue-700">
              {photo ? t('Change picture') : t('Add a profile picture')}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <p className="text-xs text-slate-600">
              {isSite ? t('Optional. If you skip it, the website logo is used.') : t('Optional. Use the same picture as your account so buyers can recognise it.')}
            </p>
            {photo && (
              <button type="button" onClick={() => { setPhoto(''); setPhotoAuto(false); setPhotoNote(''); }} className="mt-1 text-xs font-bold text-red-600">
                {t('Remove')}
              </button>
            )}
            {photoMsg && <p role="status" className="text-xs font-semibold text-red-600">{photoMsg}</p>}
            {photoNote && <p role="status" className="text-xs font-semibold text-slate-600">{photoNote}</p>}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:gap-4">
          <label className="text-sm font-bold col-span-2">
            <span className="tm-dot bg-sky-400" aria-hidden="true" />{isSite ? t('Website or app name') : t('Listing title')}
            <input className={`${field} tm-ico tm-ico-doc`} value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={120} required placeholder={isSite ? t('e.g. Addis Jobs Board') : t('e.g. Addis News Daily')} />
          </label>

          {isSite ? (
            <label className="text-sm font-bold">
              <span className="tm-dot bg-sky-400" aria-hidden="true" />{t('Website address')}
              <input className={`${field} tm-ico tm-ico-link`} value={f.url} onChange={(e) => set('url', e.target.value)} maxLength={200} required inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="example.com" />
            </label>
          ) : (
            <label className="text-sm font-bold">
              <span className="tm-dot bg-sky-400" aria-hidden="true" />{t('Username / handle')}
              <input className={`${field} tm-ico tm-ico-at`} value={f.handle} onChange={(e) => set('handle', e.target.value)} maxLength={64} required placeholder="@my_channel" />
            </label>
          )}

          {isSite ? (
            <label className="text-sm font-bold">
              {t('Type of site')}
              <select className={field} value={f.siteType} onChange={(e) => set('siteType', e.target.value as SiteType)}>
                {SITE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {t(SITE_TYPE_LABEL[st])}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="text-sm font-bold">
            <span className="tm-dot bg-amber-400" aria-hidden="true" />{t('Category')}
            <select className={`${field} tm-ico tm-ico-grid capitalize`} value={f.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(c.charAt(0).toUpperCase() + c.slice(1))}
                </option>
              ))}
            </select>
          </label>

          {isSite ? (
            <>
              <label className="text-sm font-bold">
                {t('Monthly traffic (visits)')}
                <input className={field} type="number" min={0} inputMode="numeric" value={f.monthlyVisits} onChange={(e) => set('monthlyVisits', e.target.value)} required />
              </label>
              <label className="text-sm font-bold">
                {t('Monthly pageviews')}
                <input className={field} type="number" min={0} inputMode="numeric" value={f.monthlyPageviews} onChange={(e) => set('monthlyPageviews', e.target.value)} />
              </label>

              <div className="text-sm font-bold">
                <label htmlFor="rev">{t('Monthly revenue')}</label>
                <div className="mt-1.5 flex gap-2">
                  <input id="rev" className={`${field} mt-0! min-w-0 flex-1`} type="number" min={0} inputMode="decimal" value={f.monthlyRevenue} onChange={(e) => set('monthlyRevenue', e.target.value)} placeholder="0" />
                  <div role="group" aria-label="Revenue currency" className="inline-flex shrink-0 overflow-hidden rounded-xl border border-slate-300">
                    {(['ETB', 'USD'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={f.revenueCurrency === c}
                        onClick={() => set('revenueCurrency', c)}
                        className={`px-3 text-sm font-bold ${f.revenueCurrency === c ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                {f.revenueCurrency === 'USD' && revenueETB > 0 && (
                  <p className="mt-1 text-xs font-normal text-slate-500">About {formatETB(revenueETB)} per month at 1 USD = {usdToEtb} ETB.</p>
                )}
              </div>
              <label className="text-sm font-bold">
                {t('Domain age (months)')}
                <input className={field} type="number" min={0} max={420} inputMode="numeric" value={f.domainAgeMonths} onChange={(e) => set('domainAgeMonths', e.target.value)} />
              </label>

              <div className="col-span-2">
                <label htmlFor="tech" className="text-sm font-bold">
                  {t('Tech stack')}
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20">
                  {f.techStack.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 font-mono text-xs font-semibold text-white">
                      {t}
                      <button type="button" onClick={() => removeTech(t)} aria-label={`Remove ${t}`} className="text-base leading-none opacity-70 hover:opacity-100">
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    id="tech"
                    value={techInput}
                    onChange={(e) => setTechInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTech(techInput);
                      } else if (e.key === 'Backspace' && !techInput && f.techStack.length) {
                        removeTech(f.techStack[f.techStack.length - 1]);
                      }
                    }}
                    onBlur={() => addTech(techInput)}
                    placeholder={f.techStack.length ? t('Add more') : t('Type a technology and press Enter')}
                    maxLength={30}
                    className="min-w-[10rem] flex-1 bg-transparent px-1 py-1 text-sm font-normal outline-none"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Suggestions">
                  {TECH_SUGGESTIONS.filter((t) => !f.techStack.some((x) => x.toLowerCase() === t.toLowerCase())).map((t) => (
                    <button key={t} type="button" onClick={() => addTech(t)} className="rounded-full border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-600 hover:text-blue-700">
                      + {t}
                    </button>
                  ))}
                </div>
              </div>

              <fieldset className="rounded-2xl border border-slate-200 bg-slate-50 p-3 col-span-2">
                <legend className="px-1 text-sm font-bold">{t('Domain and hosting handover')}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-bold">
                    Domain registrar
                    <input className={field} value={f.domainRegistrar} onChange={(e) => set('domainRegistrar', e.target.value)} maxLength={60} placeholder={t('e.g. Namecheap, GoDaddy')} />
                  </label>
                  <label className="text-sm font-bold">
                    Hosting provider
                    <input className={field} value={f.hostingProvider} onChange={(e) => set('hostingProvider', e.target.value)} maxLength={60} placeholder={t('e.g. Vercel, Hostinger, DigitalOcean')} />
                  </label>
                  <label className="text-sm font-bold col-span-2">
                    How will hosting, DNS and server access be handed over?
                    <textarea className={field} rows={2} maxLength={500} value={f.hostingNotes} onChange={(e) => set('hostingNotes', e.target.value)} placeholder={t('e.g. I will transfer the Vercel project and the MongoDB Atlas cluster to your accounts and push the domain with the auth code.')} />
                  </label>
                </div>
              </fieldset>
            </>
          ) : (
            <>
              <label className="text-sm font-bold">
                <span className="tm-dot bg-emerald-400" aria-hidden="true" />{t(meta.audienceLabel)}
                <input className={`${field} tm-ico tm-ico-users`} type="number" min={0} inputMode="numeric" value={f.subscribers} onChange={(e) => set('subscribers', e.target.value)} required />
              </label>
              <label className="text-sm font-bold">
                <span className="tm-dot bg-rose-400" aria-hidden="true" />{t(meta.viewsLabel)}
                <input className={`${field} tm-ico tm-ico-eye`} type="number" min={0} inputMode="numeric" value={f.avgViews} onChange={(e) => set('avgViews', e.target.value)} onBlur={() => !f.engagementRate && suggestEngagement()} />
                {f.platform === 'instagram' && (<span className="mt-1 block text-xs font-normal opacity-70">{/* tm-igreach */}{t('Optional. Instagram does not publish this. Open Instagram → Insights → Reach and type the number you see. Leave empty if unsure.')}</span>)}
              </label>
              {f.platform === 'instagram' && (
                <label className="text-sm font-bold">
                  <span className="tm-dot bg-pink-400" aria-hidden="true" />{t('Average likes per post (optional)')}
                  <input className={field} type="number" min={0} inputMode="numeric" value={f.avgLikes} onChange={(e) => set('avgLikes', e.target.value)} placeholder="25" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">{t('Instagram does not publish this number. Buyers see it marked as stated by you.')}</span>
                </label>
              )}
              {(f.platform === 'tiktok' || f.platform === 'facebook') && (
                <label className="text-sm font-bold">
                  <span className="tm-dot bg-pink-400" aria-hidden="true" />{t('Total likes')}
                  <input className={field} type="number" min={0} inputMode="numeric" value={f.totalLikes} onChange={(e) => set('totalLikes', e.target.value)} placeholder="1200000" />
                </label>
              )}
              <label className="text-sm font-bold">
                <span className="tm-dot bg-violet-400" aria-hidden="true" />{t('Engagement rate (%)')}
                <input className={`${field} tm-ico tm-ico-percent`} type="number" min={0} max={100} step="0.1" inputMode="decimal" value={f.engagementRate} onChange={(e) => set('engagementRate', e.target.value)} />
                <button type="button" onClick={suggestEngagement} className="mt-1 text-xs font-semibold text-blue-700 hover:underline">
                  {t('Calculate from views')}
                </button>
              </label>
              <label className="text-sm font-bold">
                <span className="tm-dot bg-orange-400" aria-hidden="true" />{t('Account age (months)')}
                <input className={`${field} tm-ico tm-ico-clock`} type="number" min={0} max={240} inputMode="numeric" value={f.ageMonths} onChange={(e) => set('ageMonths', e.target.value)} />
              </label>
              <label className="flex items-center gap-2 text-sm font-bold col-span-2">
                <input type="checkbox" checked={f.monetized} onChange={(e) => set('monetized', e.target.checked)} className="h-4 w-4 accent-blue-600" />
                {t('The account is monetized (earns money from the platform)')}
              </label>
            </>
          )}

          <label className="text-sm font-bold col-span-2">
            <span className="tm-dot bg-violet-400" aria-hidden="true" />{t('Description')}
            <textarea className={field} rows={3} maxLength={2000} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder={t(isSite ? 'What the site does, who uses it, how it earns, what is included in the sale.' : 'Audience, content style, countries, anything a buyer should know.')} />
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-bold">{isSite ? t('What will you hand over?') : t('How will you transfer it?')}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {transferOptions.map((m) => (
              <label key={m} className={`flex cursor-pointer gap-2 rounded-xl border p-2.5 transition sm:gap-3 sm:p-3 ${f.transferMethods.includes(m) ? 'border-blue-600 bg-blue-50' : 'border-slate-300 hover:border-blue-400'}`}>
                <input type="checkbox" checked={f.transferMethods.includes(m)} onChange={() => toggleMethod(m)} className="mt-1 h-4 w-4 shrink-0 accent-blue-600" />
                <span>
                  <span className="block text-sm font-bold">{t(TRANSFER_META[m].label)}</span>
                  <span className="hidden text-xs text-slate-600 sm:block">{t(TRANSFER_META[m].hint)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        </section>

        <button type="button" onClick={() => nextFrom(1)} className="w-full rounded-2xl bg-[var(--gold)] px-4 py-4 text-base font-extrabold text-[var(--gold-ink)] shadow-lg">{t('Next')} →</button>
        </div>
        <div className={stage === 2 ? 'space-y-6' : 'hidden'}>
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wide">{t('Pricing details')}</h2>
          <span className="shrink-0 rounded-full border border-emerald-600 px-3 py-1 text-xs font-extrabold tracking-widest text-emerald-700">{t('STEP 02')}</span>
        </div>
        <section aria-labelledby="price-h" className="rounded-2xl border-[1.5px] border-slate-900 bg-slate-50 p-4">
          <h2 id="price-h" className="text-sm font-bold">
            {t('Price')}
          </h2>
          {estimate ? (
            <div className="mt-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Estimated market value')}</p>
              <p className="text-xl font-extrabold tabular-nums">
                {formatETB(estimate.low)} - {formatETB(estimate.high)}
              </p>
              <button type="button" onClick={() => set('priceETB', String(estimate.mid))} className="mt-1 text-sm font-bold text-blue-700 hover:underline">
                {t('Use')} {formatETB(estimate.mid)}
              </button>
              <p className="mt-1 text-xs text-slate-500">{t(isSite ? 'Based on monthly revenue, traffic, domain age and whether the source code is included. It is a guide, not a guarantee.' : 'Based on audience size, engagement, average views, age and monetization. It is a guide, not a guarantee.')}</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">{t(isSite ? 'Enter your monthly visits or revenue to see an estimated price.' : 'Enter your audience size to see an estimated price.')}</p>
          )}
          <label className="mt-3 block text-sm font-bold">
            <span className="tm-dot bg-amber-400" aria-hidden="true" />{t('The amount you want to receive (ETB)')}
            <input className={`${field} tm-ico tm-ico-coin`} type="number" min={100} inputMode="numeric" value={f.priceETB} onChange={(e) => set('priceETB', e.target.value)} required />
          </label>
          <p className="mt-2 text-sm text-slate-600">{t('Enter exactly what you want to be paid. This is the amount you will receive when the sale is completed.')}</p>
        </section>

        <button type="button" onClick={() => nextFrom(2)} className="w-full rounded-2xl bg-[var(--gold)] px-4 py-4 text-base font-extrabold text-[var(--gold-ink)] shadow-lg">{t('Next')} →</button>
        <button type="button" onClick={() => goStage(1)} className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base font-extrabold">← {t('Back')}</button>
        </div>
        <div className={stage === 3 ? 'space-y-6' : 'hidden'}>
        <section className="tm-step rounded-3xl border border-amber-500 bg-white p-4 shadow-sm sm:p-6">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-blue-600" />
            <span>{t('I confirm that I am the rightful owner of this channel, account or website and I have full permission to sell it.')}</span>
          </label>
          <p className="mt-3 border-t border-slate-200 pt-3 text-xs font-semibold text-emerald-700">{t('Our platform handles all buyer communication and payment through escrow.')}</p>
        </section>

        <button type="button" onClick={() => goStage(2)} className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base font-extrabold">← {t('Back')}</button>
        </div>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        {stage === 3 && <button type="submit" disabled={busy || blocked} className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-600 px-4 py-4 text-base font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60">
          {busy ? t('Submitting...') : t('List now  →')}
        </button>}
      </form>
    </main>
  );
}
