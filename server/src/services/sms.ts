import { config } from '../config';
import { ApiError } from '../utils/http';
import { maskPhone, toInternational } from '../utils/phone';

/** Sends one SMS to an Ethiopian mobile number (09xxxxxxxx). Throws ApiError(502) when the gateway fails. */
export async function sendSms(phone: string, message: string): Promise<void> {
  if (config.sms.provider === 'console') {
    // Development only (blocked in production by assertKycConfig).
    console.log(`[SMS to ${maskPhone(phone)}] ${message}`);
    return;
  }


  if (config.sms.provider === 'smsethiopia') {
    // SMSEthiopia: POST /api/sms/send, key in the KEY header, number as 2519xxxxxxxx.
    let digits = toInternational(phone).replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '251' + digits.slice(1);
    let r: Response;
    try {
      r = await fetch('https://smsethiopia.com/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', KEY: config.sms.smsEthiopiaKey },
        body: JSON.stringify({ msisdn: digits, text: message }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ApiError(502, 'We could not send the SMS right now. Try again in a minute.');
    }
    const body = (await r.json().catch(() => ({}))) as { sent?: boolean };
    if (!r.ok || body.sent === false) {
      console.error('SMS gateway refused the message', r.status);
      throw new ApiError(502, 'We could not send the SMS right now. Try again in a minute.');
    }
    return;
  }

  // Afro Message: POST /api/send with a Bearer token. Confirm the field names against their current docs when you go live.
  let res: Response;
  try {
    res = await fetch('https://api.afromessage.com/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.sms.afroToken}` },
      body: JSON.stringify({
        from: config.sms.afroIdentifier || undefined,
        sender: config.sms.afroSender || undefined,
        to: toInternational(phone),
        message,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(502, 'We could not send the SMS right now. Try again in a minute.');
  }
  const data = (await res.json().catch(() => ({}))) as { acknowledge?: string };
  if (!res.ok || data.acknowledge !== 'success') {
    console.error('SMS gateway refused the message', res.status, data);
    throw new ApiError(502, 'We could not send the SMS right now. Try again in a minute.');
  }
}
