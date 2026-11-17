import { config } from '../config';

/** Test builds record what would have been sent instead of calling a network. */
export const emailLog: { to: string; subject: string; text: string }[] = [];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Sends one plain notification email through Resend's HTTP API (no SDK). Best effort and never throws: a failed email must not
 * break the order that caused it. Nothing secret (passwords, codes, payment details) is ever put in these emails.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  if (process.env.NODE_ENV === 'test') { emailLog.push({ to, subject, text }); return; }
  if (config.email.provider !== 'resend' || !config.email.resendKey) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.email.resendKey}` },
      body: JSON.stringify({
        from: config.email.from,
        to: [to],
        subject: subject.slice(0, 150),
        text,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0f172a">${esc(text).replace(/\n/g, '<br>')}<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0"><span style="color:#64748b;font-size:12px">Truth Market</span></div>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error('Email refused', res.status);
  } catch (e) {
    console.error('Email failed', (e as Error).message);
  }
}
