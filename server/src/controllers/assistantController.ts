import type { Request, Response as ExpressResponse } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { ApiError, asyncHandler } from '../utils/http';
import { manualPayOn } from '../services/manualPay';

const bodySchema = z.object({
  lang: z.enum(['en', 'am']).default('en'),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1000) }))
    .min(1)
    .max(12),
});

/** What the assistant may say about the platform. Money rules come from the real config, never from the model. */
function systemPrompt(lang: 'en' | 'am'): string {
  return [
    'You are the Truth Market assistant. Truth Market is an Ethiopian marketplace where people buy and sell social media accounts/channels (Telegram, TikTok, YouTube, Instagram, Facebook) and websites/web apps, priced in Ethiopian Birr (ETB).',
    `Facts you may state: the price a buyer sees on a listing is the final total they pay, and the amount a seller sees is exactly what they receive. Truth Market's service charge is already included in those figures. You do not know and must not state any percentage, fee amount or breakdown, and you must never claim that there are no fees: if asked for the breakdown, say that the price shown is final and the amount shown is what they receive. ${manualPayOn() ? 'Buyers pay by bank or Telebirr transfer and upload the receipt; an administrator confirms the money, and it is then held in escrow.' : 'Buyers pay through Chapa and the money is held in escrow.'} After the seller reports the handover the buyer has ${config.inspectionMs / 3_600_000} hours to inspect and may open a dispute; with no dispute the seller's money is released. Sellers can list after they log in; the National ID + phone-number + code check is needed only before they withdraw money. A new listing may go live straight away or may wait for a quick team review. There is no price negotiation, bidding or offer feature: the seller sets one price and the buyer pays that price. Withdrawals are paid out by the Truth Market team after a check.`,
    'Rules: be short and practical. Never ask for passwords, OTP codes, full National ID numbers or card details, and tell users never to share them. You cannot see orders, balances or accounts and cannot change anything; for a specific order or payment problem tell the user to open the order page or contact support. Do not give legal or financial advice. Remind users that platforms may forbid selling accounts, so they should check each platform\'s rules. If you do not know something, say so.',
    lang === 'am' ? 'Reply in Amharic (አማርኛ) unless the user writes in English.' : 'Reply in English unless the user writes in Amharic.',
  ].join('\n');
}

/** Asks Google Gemini (used only when no Anthropic key is set). The key stays on the server. */
async function askGemini(system: string, turns: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.assistant.geminiModel)}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.assistant.geminiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: turns.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 2048 },
      }),
    });
  } catch (e) {
    console.error('Assistant request failed', (e as Error).message);
    throw new ApiError(502, 'The assistant could not be reached. Please try again.');
  }
  const data = (await r.json().catch(() => ({}))) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { status?: string; message?: string } };
  if (!r.ok) {
    // tm-geminilog: Google's message names the cause (API off, key restricted, model not allowed). It never contains our key.
    console.error('Assistant provider error', r.status, data.error?.status ?? '', String(data.error?.message ?? '').slice(0, 300));
    throw new ApiError(502, 'The assistant is unavailable right now.');
  }
  const reply = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
  if (!reply) throw new ApiError(502, 'The assistant gave no answer. Please try again.');
  return reply;
}

/** Asks Groq (free tier, OpenAI-compatible). Used when there is no Anthropic key. The key stays on the server. */
async function askGroq(system: string, turns: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  let r: Response;
  try {
    r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.assistant.groqKey}` },
      body: JSON.stringify({
        model: config.assistant.groqModel,
        max_tokens: config.assistant.maxOutputTokens,
        temperature: 0.3,
        messages: [{ role: 'system', content: system }, ...turns],
      }),
    });
  } catch (e) {
    console.error('Assistant request failed', (e as Error).message);
    throw new ApiError(502, 'The assistant could not be reached. Please try again.');
  }
  const data = (await r.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[] };
  if (!r.ok) {
    console.error('Assistant provider error', r.status);
    throw new ApiError(r.status === 429 ? 429 : 502, r.status === 429 ? 'The assistant is busy right now. Please try again in a minute.' : 'The assistant is unavailable right now.');
  }
  const reply = (data.choices?.[0]?.message?.content ?? '').trim();
  if (!reply) throw new ApiError(502, 'The assistant gave no answer. Please try again.');
  return reply;
}

/** Asks Cloudflare Workers AI (free daily allowance). Used when there is no Anthropic or Groq key. The token stays on the server. */
async function askCloudflare(system: string, turns: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  let r: Response;
  try {
    r = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.assistant.cfAccountId)}/ai/run/${config.assistant.cfModel}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(25_000),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.assistant.cfToken}` },
        body: JSON.stringify({ messages: [{ role: 'system', content: system }, ...turns], max_tokens: config.assistant.maxOutputTokens }),
      },
    );
  } catch (e) {
    console.error('Assistant request failed', (e as Error).message);
    throw new ApiError(502, 'The assistant could not be reached. Please try again.');
  }
  const data = (await r.json().catch(() => ({}))) as { result?: { response?: string; choices?: { message?: { content?: string } }[] } };
  if (!r.ok) {
    console.error('Assistant provider error', r.status);
    throw new ApiError(r.status === 429 ? 429 : 502, r.status === 429 ? 'The assistant is busy right now. Please try again in a minute.' : 'The assistant is unavailable right now.');
  }
  const reply = (data.result?.response ?? data.result?.choices?.[0]?.message?.content ?? '').trim();
  if (!reply) throw new ApiError(502, 'The assistant gave no answer. Please try again.');
  return reply;
}

/** POST /api/assistant { lang, messages } -> { reply }. The Anthropic key never leaves the server. */
export const chat = asyncHandler(async (req: Request, res: ExpressResponse) => {
  if (!config.assistant.apiKey && !config.assistant.groqKey && !(config.assistant.cfToken && config.assistant.cfAccountId) && !config.assistant.geminiKey) throw new ApiError(503, 'The assistant is not switched on yet.');
  const { lang, messages } = bodySchema.parse(req.body);
  // The API needs the conversation to start with a user turn.
  const turns = messages[0].role === 'user' ? messages : messages.slice(1);
  if (turns.length === 0) throw new ApiError(400, 'Invalid conversation');
  if (!config.assistant.apiKey) {
    // tm-amharic-route: the free small models write broken Amharic. Amharic goes to Gemini only; otherwise a safe fixed message.
    const lastUser = [...turns].reverse().find((m) => m.role === 'user')?.content ?? '';
    if (lang === 'am' || /[\u1200-\u137F]/.test(lastUser)) {
      const safe = 'ይቅርታ፣ ረዳቱ አሁን መመለስ አልቻለም። እባክዎ የተለመዱ ጥያቄዎች (FAQ) ገጽን ይመልከቱ ወይም ድጋፍን ያነጋግሩ።';
      if (!config.assistant.geminiKey) { res.json({ reply: safe }); return; }
      try {
        res.json({ reply: await askGemini(systemPrompt(lang), turns) });
      } catch {
        res.json({ reply: safe });
      }
      return;
    }
    const cfOn = Boolean(config.assistant.cfToken && config.assistant.cfAccountId);
    const ask = config.assistant.groqKey ? askGroq : cfOn ? askCloudflare : askGemini;
    res.json({ reply: await ask(systemPrompt(lang), turns) });
    return;
  }

  let r: Response;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { 'content-type': 'application/json', 'x-api-key': config.assistant.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: config.assistant.model, max_tokens: config.assistant.maxOutputTokens, system: systemPrompt(lang), messages: turns }),
    });
  } catch (e) {
    console.error('Assistant request failed', (e as Error).message);
    throw new ApiError(502, 'The assistant could not be reached. Please try again.');
  }
  const data = (await r.json().catch(() => ({}))) as { content?: { type: string; text?: string }[] };
  if (!r.ok) {
    console.error('Assistant provider error', r.status);
    throw new ApiError(502, 'The assistant is unavailable right now.');
  }
  const reply = (data.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
  if (!reply) throw new ApiError(502, 'The assistant gave no answer. Please try again.');
  res.json({ reply });
});
