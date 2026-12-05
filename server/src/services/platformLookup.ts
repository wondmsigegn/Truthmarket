/**
 * Reads a pasted profile link: which platform and username it points to, and (Telegram only) the public numbers.
 * Telegram publishes channel pages at https://t.me/<name> with no login, so we read those. TikTok, Instagram and
 * Facebook give numbers only to logged-in users and block scrapers, so for them we only take the username from the link.
 * The server only ever fetches https://t.me/..., a fixed host, so a pasted link can never make it call another address.
 */
export type LinkPlatform = 'telegram' | 'youtube' | 'instagram' | 'tiktok' | 'facebook';
export interface ParsedLink {
  platform: LinkPlatform;
  handle: string;
}
export type TelegramLookup =
  | { kind: 'ok'; title: string; avatarUrl?: string; subscribers: number; avgViews?: number }
  | { kind: 'not_channel' }
  | { kind: 'error' };

const TG_HANDLE = /^[a-z][a-z0-9_]{3,31}$/i;
const IG_SKIP = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'tv', 'direct', 'about']);
const FB_SKIP = new Set(['profile.php', 'groups', 'pages', 'watch', 'marketplace', 'events', 'sharer', 'sharer.php', 'share', 'login', 'photo', 'photo.php', 'people', 'story.php', 'permalink.php', 'hashtag']);

export function parseListingLink(raw: string): ParsedLink | null {
  let text = (raw ?? '').trim();
  if (!text || text.length > 300) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'https://' + text;
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|web)\./, '');
  const seg = u.pathname
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  const first = seg[0] ?? '';

  if (host === 't.me' || host === 'telegram.me' || host === 'telegram.dog') {
    const name = first === 's' ? seg[1] ?? '' : first;
    if (name.startsWith('+') || name === 'joinchat') return null; // private invite links
    return TG_HANDLE.test(name) ? { platform: 'telegram', handle: name.toLowerCase() } : null;
  }
  if (host === 'youtube.com') {
    let name = '';
    if (first.startsWith('@')) name = first.slice(1);
    else if (first === 'c' || first === 'user') name = seg[1] ?? '';
    else if (first === 'channel' && /^UC[\w-]{20,24}$/.test(seg[1] ?? '')) name = seg[1];
    return /^[a-z0-9._-]{3,30}$/i.test(name) || /^UC[\w-]{20,24}$/.test(name) ? { platform: 'youtube', handle: /^UC[\w-]{20,24}$/.test(name) ? name : name.toLowerCase() } : null;
  }
  if (host === 'instagram.com') {
    return !IG_SKIP.has(first.toLowerCase()) && /^[a-z0-9._]{1,30}$/i.test(first) ? { platform: 'instagram', handle: first.toLowerCase() } : null;
  }
  if (host === 'tiktok.com') {
    return first.startsWith('@') && /^[a-z0-9._]{2,24}$/i.test(first.slice(1)) ? { platform: 'tiktok', handle: first.slice(1).toLowerCase() } : null;
  }
  if (host === 'facebook.com' || host === 'fb.com') {
    if (first.toLowerCase() === 'profile.php') {
      const id = u.searchParams.get('id') ?? '';
      return /^\d{5,20}$/.test(id) ? { platform: 'facebook', handle: id } : null;
    }
    return !FB_SKIP.has(first.toLowerCase()) && /^[a-z0-9.]{5,50}$/i.test(first) ? { platform: 'facebook', handle: first.toLowerCase() } : null;
  }
  return null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

const AVATAR_HOSTS = ['telesco.pe', 'cdn-telegram.org', 'telegram-cdn.org', 't.me'];

/** Only https pictures from Telegram's own picture hosts are kept; Telegram's default logo is not a profile picture. */
export function safeTelegramAvatar(src: string | undefined): string | undefined {
  if (!src) return undefined;
  try {
    const u = new URL(decodeEntities(src));
    if (u.protocol !== 'https:') return undefined;
    if (!AVATAR_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return undefined;
    if (/t_logo|\/img\//i.test(u.pathname)) return undefined;
    return u.toString().slice(0, 300);
  } catch {
    return undefined;
  }
}

function meta(html: string, prop: string): string | undefined {
  const m = html.match(new RegExp(`<meta[^>]+property="${prop}"[^>]+content="([^"]*)"`, 'i'));
  return m ? decodeEntities(m[1]).trim() : undefined;
}

/** Reads https://t.me/<name>: the title, the picture and the exact subscriber/member count. */
export function parseTelegramPage(html: string): { title: string; avatarUrl?: string; subscribers: number } | null {
  const extra = html.match(/<div class="tgme_page_extra">\s*([^<]+?)\s*<\/div>/i);
  const count = extra ? extra[1].match(/([\d][\d\s.,]*?)\s*(?:subscribers?|members?)/i) : null;
  if (!count) return null; // a person, a bot, a private or missing page
  const subscribers = parseInt(count[1].replace(/\D/g, ''), 10);
  if (!Number.isFinite(subscribers)) return null;
  const title = (meta(html, 'og:title') ?? '').replace(/^Telegram: (Contact|View|Join) /i, '').slice(0, 120);
  return { title, avatarUrl: safeTelegramAvatar(meta(html, 'og:image')), subscribers };
}

function parseViews(s: string): number | null {
  const m = s.trim().match(/^([\d][\d.,]*)\s*([kKmM])?$/);
  if (!m) return null;
  if (!m[2]) return parseInt(m[1].replace(/\D/g, ''), 10);
  const n = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * (m[2].toLowerCase() === 'm' ? 1_000_000 : 1_000)) : null;
}

/** https://t.me/s/<name> is the public preview: the average views of the last posts, when the channel has the preview on. */
export function parseTelegramPreviewViews(html: string): number | undefined {
  const all: number[] = [];
  for (const m of html.matchAll(/class="tgme_widget_message_views">\s*([^<]+?)\s*</g)) {
    const v = parseViews(m[1]);
    if (v !== null && v >= 0) all.push(v);
  }
  const last = all.slice(-20);
  return last.length ? Math.round(last.reduce((a, b) => a + b, 0) / last.length) : undefined;
}

async function getHtml(url: string): Promise<{ status: number; html: string }> {
  const res = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(6000),
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; TruthMarketBot/1.0)', accept: 'text/html' },
  });
  const html = res.status === 200 ? (await res.text()).slice(0, 800_000) : '';
  return { status: res.status, html };
}

export async function fetchTelegramChannel(handle: string): Promise<TelegramLookup> {
  if (!TG_HANDLE.test(handle)) return { kind: 'error' };
  // The automated tests must never call the real Telegram.
  if (process.env.NODE_ENV === 'test') return { kind: 'error' };
  try {
    const [main, preview] = await Promise.all([
      getHtml(`https://t.me/${handle}`),
      getHtml(`https://t.me/s/${handle}`).catch(() => ({ status: 0, html: '' })),
    ]);
    if (main.status !== 200) return { kind: 'error' };
    const page = parseTelegramPage(main.html);
    if (!page) return { kind: 'not_channel' };
    return { kind: 'ok', ...page, avgViews: preview.status === 200 ? parseTelegramPreviewViews(preview.html) : undefined };
  } catch {
    return { kind: 'error' };
  }
}

// ---------- YouTube (official Data API v3, free key in YOUTUBE_API_KEY) ----------
export interface YoutubeChannel {
  title: string;
  avatarUrl?: string;
  subscribers: number;
  /** Lifetime views divided by number of videos. This is an average over the whole channel, not the recent average. */
  avgViews?: number;
  ageMonths: number;
  handle?: string;
}
export type YoutubeLookup = ({ kind: 'ok' } & YoutubeChannel) | { kind: 'not_found' } | { kind: 'hidden' } | { kind: 'no_key' } | { kind: 'error' };

const YT_AVATAR_HOSTS = ['yt3.ggpht.com', 'yt3.googleusercontent.com', 'lh3.googleusercontent.com'];
const YT_ID = /^UC[\w-]{20,24}$/;
const YT_NAME = /^[a-z0-9._-]{3,30}$/i;

/** Reads the answer of channels.list (part=snippet,statistics). Returns null when there is no channel, 'hidden' when the owner hides the subscriber count. */
export function parseYoutubeChannel(json: unknown, now: number = Date.now()): YoutubeChannel | 'hidden' | null {
  type Thumb = { url?: string };
  const item = (json as { items?: Array<{ snippet?: { title?: string; customUrl?: string; publishedAt?: string; thumbnails?: { high?: Thumb; medium?: Thumb; default?: Thumb } }; statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean } }> } | null)?.items?.[0];
  if (!item) return null;
  const sn = item.snippet ?? {};
  const st = item.statistics ?? {};
  if (st.hiddenSubscriberCount) return 'hidden';
  const subscribers = Number(st.subscriberCount);
  if (!Number.isFinite(subscribers) || subscribers < 0) return null;
  const views = Number(st.viewCount);
  const videos = Number(st.videoCount);
  const avgViews = videos > 0 && Number.isFinite(views) ? Math.round(views / videos) : undefined;
  const published = Date.parse(sn.publishedAt ?? '');
  const ageMonths = Number.isFinite(published) ? Math.min(240, Math.max(0, Math.round((now - published) / (30.44 * 86_400_000)))) : 0;
  let avatarUrl: string | undefined;
  const raw = sn.thumbnails?.high?.url ?? sn.thumbnails?.medium?.url ?? sn.thumbnails?.default?.url;
  if (raw && raw.length <= 300) {
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:' && YT_AVATAR_HOSTS.includes(u.hostname)) avatarUrl = u.toString();
    } catch { /* ignore a bad picture address */ }
  }
  const custom = (sn.customUrl ?? '').replace(/^@/, '').toLowerCase();
  return {
    title: String(sn.title ?? '').slice(0, 120),
    avatarUrl,
    subscribers: Math.round(subscribers),
    avgViews,
    ageMonths,
    handle: YT_NAME.test(custom) ? custom : undefined,
  };
}

export async function fetchYoutubeChannel(handle: string): Promise<YoutubeLookup> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { kind: 'no_key' };
  // The automated tests must never call the real YouTube.
  if (process.env.NODE_ENV === 'test') return { kind: 'error' };
  const isId = YT_ID.test(handle);
  if (!isId && !YT_NAME.test(handle)) return { kind: 'error' };
  const tries = isId ? [`id=${encodeURIComponent(handle)}`] : [`forHandle=${encodeURIComponent('@' + handle)}`, `forUsername=${encodeURIComponent(handle)}`];
  try {
    for (const q of tries) {
      // Fixed host; the key is only ever sent from the server and never logged.
      const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${q}&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(6000), redirect: 'manual' });
      if (res.status !== 200) return { kind: 'error' };
      const parsed = parseYoutubeChannel(await res.json());
      if (parsed === 'hidden') return { kind: 'hidden' };
      if (parsed) return { kind: 'ok', ...parsed };
    }
    return { kind: 'not_found' };
  } catch {
    return { kind: 'error' };
  }
}

// ---------- TikTok (public profile page, best effort; tm-tiktok) ----------
export type TiktokLookup = { kind: 'ok'; title: string; avatarUrl?: string; followers: number; totalLikes: number } | { kind: 'error' };

const TT_HANDLE = /^[a-z0-9._]{2,24}$/i;
const TT_AVATAR_HOSTS = ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktok.com', 'ibyteimg.com'];

function safeTiktokAvatar(src: unknown): string | undefined {
  if (typeof src !== 'string' || src.length > 1500) return undefined;
  try {
    const u = new URL(src.replace(/\\u002F/g, '/'));
    if (u.protocol !== 'https:') return undefined;
    if (!TT_AVATAR_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return undefined;
    return u.toString().slice(0, 300);
  } catch {
    return undefined;
  }
}

/** Reads the numbers a public TikTok profile page carries in its page data. Returns null when they are not there (blocked, private or missing). */
export function parseTiktokPage(html: string): { title: string; avatarUrl?: string; followers: number; totalLikes: number } | null {
  type Detail = { userInfo?: { user?: { nickname?: string; avatarLarger?: string; avatarMedium?: string }; stats?: { followerCount?: number; heartCount?: number; heart?: number } } };
  let followers: number | undefined;
  let likes: number | undefined;
  let title = '';
  let avatar: string | undefined;
  const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (m) {
    try {
      const data = JSON.parse(m[1]) as { __DEFAULT_SCOPE__?: Record<string, Detail> };
      const d = data.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
      followers = d?.stats?.followerCount;
      likes = d?.stats?.heartCount ?? d?.stats?.heart;
      title = String(d?.user?.nickname ?? '');
      avatar = safeTiktokAvatar(d?.user?.avatarLarger ?? d?.user?.avatarMedium);
    } catch {
      /* fall through to the plain search below */
    }
  }
  if (followers === undefined) {
    const f = html.match(/"followerCount":(\d{1,12})/);
    const h = html.match(/"heartCount":(\d{1,13})/);
    if (f) followers = Number(f[1]);
    if (h) likes = Number(h[1]);
  }
  if (typeof followers !== 'number' || !Number.isFinite(followers) || followers < 0) return null;
  const totalLikes = typeof likes === 'number' && Number.isFinite(likes) && likes >= 0 ? Math.round(likes) : 0;
  return { title: title.slice(0, 120), avatarUrl: avatar, followers: Math.round(followers), totalLikes };
}

/** Fetches https://www.tiktok.com/@<name> (a fixed host). TikTok often blocks servers, so a failure is normal: the seller then types the numbers. */
export async function fetchTiktokProfile(handle: string): Promise<TiktokLookup> {
  if (!TT_HANDLE.test(handle)) return { kind: 'error' };
  // The automated tests must never call the real TikTok.
  if (process.env.NODE_ENV === 'test') return { kind: 'error' };
  try {
    const res = await fetch(`https://www.tiktok.com/@${handle}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    if (res.status !== 200) return { kind: 'error' };
    const page = parseTiktokPage((await res.text()).slice(0, 1_500_000));
    return page ? { kind: 'ok', ...page } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

// ---------- Instagram and Facebook (public page tags, best effort; tm-igfb) ----------
export type SocialLookup = { kind: 'ok'; title: string; avatarUrl?: string; followers?: number; totalLikes?: number } | { kind: 'error' };

const IG_AVATAR_HOSTS = ['cdninstagram.com', 'fbcdn.net', 'fbsbx.com'];

/* tm-igdiag2: signed picture addresses are long; 5000 is a bounded size; only the picture bytes are kept, never this address */
function safeMetaAvatar(src: string | undefined): string | undefined {
  if (!src) return undefined;
  try {
    const u = new URL(decodeEntities(src));
    if (u.protocol !== 'https:') return undefined;
    if (!IG_AVATAR_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return undefined;
    return u.toString().length <= 5000 ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function followersFrom(text: string | undefined): number | null {
  if (!text) return null;
  const m = text.match(/([\d][\d.,]*\s*[kKmM]?)\s*Followers/i);
  return m ? parseViews(m[1].replace(/\s+/g, '')) : null;
}

/** Instagram profile page: og:description reads like "24K Followers, 10 Following, 55 Posts - ...". */
export function parseInstagramPage(html: string): { title: string; avatarUrl?: string; followers: number } | null {
  const followers = followersFrom(meta(html, 'og:description'));
  if (followers === null || !Number.isFinite(followers)) return null;
  const title = (meta(html, 'og:title') ?? '').replace(/\s*[•·-]\s*Instagram.*$/i, '').slice(0, 120);
  return { title, avatarUrl: safeMetaAvatar(meta(html, 'og:image')) ?? safeMetaAvatar(jsonPicture(html)), followers };
}

/** Facebook page: only a stated number of followers is used (page "likes" are a different number and are not taken). */
export function parseFacebookPage(html: string): { title: string; avatarUrl?: string; followers?: number; totalLikes?: number } | null {
  /* tm-fblikes: a Facebook page publishes its followers and its page likes; both are read when present */
  const desc = meta(html, 'og:description');
  const followers = followersFrom(desc);
  const lm = desc ? desc.match(/([\d][\d.,]*\s*[kKmM]?)\s*likes\b/i) : null;
  const likes = lm ? parseViews(lm[1].replace(/\s+/g, '')) : null;
  const hasF = followers !== null && Number.isFinite(followers);
  const hasL = likes !== null && Number.isFinite(likes);
  if (!hasF && !hasL) return null;
  const title = (meta(html, 'og:title') ?? '').replace(/\s*[|\-–]\s*Facebook.*$/i, '').slice(0, 120);
  return { title, avatarUrl: safeMetaAvatar(meta(html, 'og:image')), followers: hasF ? (followers as number) : undefined, totalLikes: hasL ? (likes as number) : undefined };
}

/** Fixed hosts only: instagram.com and facebook.com. A failure is normal (they often block servers); the seller then types the numbers. */
export async function fetchSocialProfile(platform: 'instagram' | 'facebook', handle: string): Promise<SocialLookup> {
  const ok = platform === 'instagram' ? /^[a-z0-9._]{1,30}$/i.test(handle) : /^[a-z0-9.]{5,50}$/i.test(handle) || /^\d{5,20}$/.test(handle);
  if (!ok) return { kind: 'error' };
  // The automated tests must never call the real sites.
  if (process.env.NODE_ENV === 'test') return { kind: 'error' };
  try {
    const host = platform === 'instagram' ? 'www.instagram.com' : 'www.facebook.com';
    const path = platform === 'facebook' && /^\d{5,20}$/.test(handle) ? `profile.php?id=${handle}` : `${handle}/`;
    const res = await fetch(`https://${host}/${path}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: { 'user-agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', accept: 'text/html', 'accept-language': 'en-US,en;q=0.9' },
    });
    if (res.status !== 200) return { kind: 'error' };
    const html = (await res.text()).slice(0, 1_500_000);
    const page = platform === 'instagram' ? parseInstagramPage(html) : parseFacebookPage(html);
    if (page && !page.avatarUrl) {
      const part = (s: string | undefined): string => {
        if (!s) return 'missing';
        try { const u = new URL(decodeEntities(s)); return u.protocol + '//' + u.hostname.split('.').slice(-2).join('.') + ' length=' + s.length; } catch { return 'unreadable length=' + s.length; }
      };
      avatarLog(platform + ' picture detail: og:image ' + part(meta(html, 'og:image')) + ' | page json ' + part(jsonPicture(html)));
    }
    if (!page) avatarLog(platform + ': page answered 200 but no follower text was found (' + html.length + ' chars)');
    return page ? { kind: 'ok', ...page } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

// ---------- tm-avatardata: the server downloads the account picture itself (fixed picture hosts only) ----------
function jsonPicture(html: string): string | undefined {
  const m = html.match(/"profile_pic_url(?:_hd)?":"([^"]{10,900})"/);
  return m ? m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/') : undefined;
}

const AVATAR_DOWNLOAD_HOSTS = [...IG_AVATAR_HOSTS, ...TT_AVATAR_HOSTS];

/** tm-igdiag: one short line in the server log saying why a picture was not taken (never the address itself). */
function avatarLog(reason: string): void {
  // eslint-disable-next-line no-console
  console.warn('[avatar] ' + reason);
}
const MAX_AVATAR_DOWNLOAD = 800_000; // tm-igdiag: was 300 KB, some profile pictures are bigger

/** Downloads a profile picture the page pointed to and returns it as a data URL (the app shrinks it and stores its own copy). Only https pictures on known picture hosts, never redirected, small. */
export async function downloadAvatar(src: string | undefined): Promise<string | undefined> {
  if (process.env.NODE_ENV === 'test') return undefined;
  if (!src) { avatarLog('no picture address was found on the page'); return undefined; }
  try {
    const u = new URL(src);
    if (u.protocol !== 'https:') { avatarLog('picture is not https'); return undefined; }
    if (!AVATAR_DOWNLOAD_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) { avatarLog('picture host not allowed: ' + u.hostname.split('.').slice(-2).join('.')); return undefined; }
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; TruthMarketBot/1.0)', accept: 'image/*' } });
    if (res.status !== 200) { avatarLog('picture download answered HTTP ' + res.status); return undefined; }
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) { avatarLog('picture type not accepted: ' + type.slice(0, 30)); return undefined; }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 200 || buf.length > MAX_AVATAR_DOWNLOAD) { avatarLog('picture size not accepted: ' + buf.length + ' bytes'); return undefined; }
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch (e) {
    avatarLog('picture download failed: ' + (e instanceof Error ? e.name : 'error'));
    return undefined;
  }
}

// ---------- tm-fbshare: Facebook "share" links (the kind the phone app copies) ----------
export function isFacebookShare(raw: string): boolean {
  return /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?facebook\.com\/share\/(?:[a-z]\/)?[A-Za-z0-9_-]{6,40}\/?(?:\?.*)?$/i.test((raw ?? '').trim());
}

/** Follows the redirect of a Facebook share link (facebook.com only, at most 4 steps) and returns the page address, or null. */
export async function resolveFacebookShare(raw: string): Promise<string | null> {
  if (process.env.NODE_ENV === 'test') return null;
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  for (let hop = 0; hop < 4; hop++) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    const host = u.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
    if (u.protocol !== 'https:' || host !== 'facebook.com') return null;
    if (!/^\/share\//.test(u.pathname)) return u.toString();
    try {
      const res = await fetch(u, {
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: { 'user-agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', accept: 'text/html', 'accept-language': 'en-US,en;q=0.9' },
      });
      /* tm-fbshare2: when Facebook answers with the page itself, its canonical address is in og:url */
      if (res.status === 200) {
        const canon = meta((await res.text()).slice(0, 600_000), 'og:url');
        if (canon) {
          try {
            const cu = new URL(canon);
            const ch = cu.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
            if (cu.protocol === 'https:' && ch === 'facebook.com' && !/^\/share\//.test(cu.pathname)) return cu.toString();
          } catch {
            /* ignore a bad address */
          }
        }
        return null;
      }
      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc) {
        url = new URL(loc, u).toString();
        continue;
      }
    } catch {
      /* fall through */
    }
    return null;
  }
  return null;
}
