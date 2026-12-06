const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';

/** tm-share: the address that shows a picture preview when pasted in Telegram/WhatsApp. Falls back to the normal link. */
export function shareLink(id: string, fallback: string): string {
  const origin = BASE.replace(/\/api\/?$/, '');
  return /^https:\/\//.test(origin) ? `${origin}/s/${id}` : fallback;
}

export function telegramShare(link: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
}
