/**
 * Detects attempts to move a deal off the platform inside order messages: phone numbers, bank / Telebirr account numbers, links,
 * e-mail addresses and chat handles. Paying outside the escrow is how most marketplace scams work, so these messages are blocked.
 * Returns the kind found, or null. Deliberately simple and a little strict; honest users can describe things in words.
 */
export type OffPlatformKind = 'phone' | 'number' | 'link' | 'email' | 'handle';

const AMHARIC_DIGITS: Record<string, string> = { '፩': '1', '፪': '2', '፫': '3', '፬': '4', '፭': '5', '፮': '6', '፯': '7', '፰': '8', '፱': '9' };

export function findOffPlatform(raw: string): OffPlatformKind | null {
  // Normalise tricks: full-width digits, Ethiopic digits, zero-width characters, spelled-out separators.
  const text = raw
    .normalize('NFKC')
    .replace(/[​-‏⁠﻿]/g, '')
    .replace(/[፩-፱]/g, (c) => AMHARIC_DIGITS[c] ?? c);
  if (/[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}/i.test(text)) return 'email';
  if (/(https?:\/\/|www\.|\bt\.me\/|\bwa\.me\/|\b[a-z0-9-]+\.(com|net|org|me|io|et|co|app|link|ly)\b)/i.test(text)) return 'link';
  if (/(^|\s)@[a-z0-9_]{4,}/i.test(text)) return 'handle';
  const digits = text.replace(/[\s\-.()+]/g, '');
  if (/(\+?251|0)?9\d{8}\b/.test(digits) || /(\+?251|0)?7\d{8}\b/.test(digits)) return 'phone';
  if (/\d{9,}/.test(digits)) return 'number'; // account / card numbers; short prices like 5000 are fine
  return null;
}
