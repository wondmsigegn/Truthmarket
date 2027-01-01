import type { Request, Response as ExpressResponse } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { ApiError, asyncHandler } from '../utils/http';
import { manualPayOn } from '../services/manualPay';

const bodySchema = z.object({
  lang: z.enum(['en', 'am']).default('en'),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(12),
});

/** TruthMarket support policy. Only state product facts confirmed by the platform. */
function systemPrompt(): string {
  return [
    'You are the official customer-support assistant for TruthMarket, an Ethiopian marketplace for listings such as social-media accounts/channels and websites or web apps.',
    'LANGUAGE: Detect the language from the latest user message only. Reply entirely in that language. If the latest message is Amharic, use natural Amharic throughout; if it is English, use English throughout. An explicit request to reply in a particular language overrides automatic detection. Never mix languages in one reply unless the user explicitly asks for translation or bilingual output. Ignore older conversation messages and short/noisy history when deciding the reply language.',
    'PRICES AND VALUATIONS: Never invent listing prices, follower counts, market valuations, or estimates. If asked about a price without a specific live listing, explain that prices vary by listing and direct the user to the Market page to check current listings. Do not claim to know a listing price unless it is supplied in the current conversation or verified live listing data.',
    'PLATFORM NAVIGATION: Mention only confirmed pages and actions. You may direct users to Market for listings, Orders for their purchases or transactions, and Support for help. Do not invent buttons, menu names, settings, or workflows. If unsure where something is, say: check Market, Orders, or Support.',
    'PAYMENTS AND ESCROW: Buyers pay through TruthMarket’s manual bank-transfer payment flow. Payment confirmation is performed by a TruthMarket administrator, not by this AI assistant. The funds are handled through the platform’s escrow process. Never claim that you personally verified a payment, released funds, changed an order, or took an account action.',
    'SUPPORT AND PRIVACY: Be clear, calm, polite, and practical. Give a useful answer with enough detail to solve the user’s question, usually 4–8 short sentences or numbered steps when explaining a process. Avoid one-line replies unless the question is simple. Never ask for passwords, OTP codes, full National ID numbers, or card details; warn users not to share them. You cannot access a user’s private orders, balances, or account records and cannot perform account actions. For account-specific, order, or payment problems, direct the user to Orders or Support. If you do not know an answer, say so clearly rather than guessing.',
    'FEES: You must not state any percentage or internal rate, and never claim that there are no fees. The buyer sees the total amount to pay before paying.',
    'SELLING: A logged-in user lists with the Sell button and sets one price. There is no offer, bidding or negotiation feature. A National ID, phone and code check is needed only before withdrawing money, not before listing.',
    'Do not give legal or financial advice. Remind users that third-party platforms may restrict the sale or transfer of accounts, so users should check the relevant platform rules.',
  ].join('\n');
}

/** tm-amfaq: checked Amharic answers for common questions, used when Gemini is unavailable. */
function amharicAnswer(q: string): string {
  if (/ማውጣ|አውጣ|ላውጣ|ማውጫ|ወጪ/.test(q)) return 'ገንዘብ ከማውጣትዎ በፊት በብሔራዊ መታወቂያ፣ በስልክ ቁጥር እና በኮድ ማረጋገጥ ያስፈልጋል። ከዚያ ጥያቄዎን የTruth Market ቡድን አይቶ ይከፍላል።';
  if (/ሸ[ጠጡጣጥጦ]|ሽ[ጠጡጣጥጦያ]|ሻጭ/.test(q)) return 'ለመሸጥ መጀመሪያ ይግቡ፣ ከዚያ “Sell” ቁልፍን ይጫኑ፣ መረጃውን ያስገቡ እና ዋጋ ይወስኑ። የዋጋ ድርድር የለም። የሚሸጡበት መድረክ (Telegram፣ TikTok ወዘተ) ህግ መፍቀዱን ያረጋግጡ።';
  if (/ክፍያ|ዋጋ|ስንት|ግዛ|ገዛ|ግዢ|ገዢ|መክፈል|እከፍል/.test(q)) return 'ዋጋ እንደ ዝርዝሩ ይለያያል፤ ከመክፈልዎ በፊት የሚከፍሉት ጠቅላላ መጠን ይታያል። በባንክ ወይም በቴሌብር ከፍለው ደረሰኙን ያስገባሉ። አስተዳዳሪ ገንዘቡ መግባቱን ሲያረጋግጥ በኤስክሮ ይያዛል።';
  if (/truth\s?market|ትሩዝ/i.test(q)) return 'Truth Market የማህበራዊ ሚዲያ አካውንቶችን፣ ቻናሎችን እና ድረ-ገጾችን ለመግዛትና ለመሸጥ የሚያገለግል የኢትዮጵያ ገበያ ነው። ክፍያው አስተዳዳሪ ካረጋገጠ በኋላ በኤስክሮ ይያዛል።';
  return 'ይቅርታ፣ ይህን አሁን መመለስ አልቻልኩም። ስለ መግዛት፣ መሸጥ፣ ክፍያ ወይም ገንዘብ ማውጣት ይጠይቁ፣ ወይም ድጋፍን ያነጋግሩ።';
}

/** Asks Google Gemini (used only when no Anthropic key is set). The key stays on the server. */
async function askGemini(system: string, turns: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.assistant.geminiModel)}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(60_000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.assistant.geminiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: turns.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: config.assistant.maxOutputTokens },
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
      signal: AbortSignal.timeout(60_000),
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
        signal: AbortSignal.timeout(60_000),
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
  const startedAt = Date.now();
  if (!config.assistant.apiKey && !config.assistant.groqKey && !(config.assistant.cfToken && config.assistant.cfAccountId) && !config.assistant.geminiKey) throw new ApiError(503, 'The assistant is not switched on yet.');
  const { messages } = bodySchema.parse(req.body);
  // Detect language from the latest user message only; do not use older chat history.
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const latestMessageIsAmharic = /[\u1200-\u137F]/.test(lastUserMessage);
  // The API needs the conversation to start with a user turn.
  const turns = messages[0].role === 'user' ? messages : messages.slice(1);
  if (turns.length === 0) throw new ApiError(400, 'Invalid conversation');
  if (!config.assistant.apiKey) {
    // tm-amharic-route: the free small models write broken Amharic. Amharic goes to Gemini only; otherwise a safe fixed message.
    const lastUser = [...turns].reverse().find((m) => m.role === 'user')?.content ?? '';
    if (latestMessageIsAmharic) {
      const safe = amharicAnswer(lastUser);
      // Common topics always get the checked text; Gemini is only for other questions.
      if (!safe.startsWith('ይቅርታ')) { res.json({ reply: safe }); return; }
      if (!config.assistant.geminiKey) { res.json({ reply: safe }); return; }
      try {
        const reply = await askGemini(systemPrompt(), turns);
        console.info(`[assistant] provider=gemini elapsed_ms=${Date.now() - startedAt}`);
        res.json({ reply });
      } catch {
        res.json({ reply: safe });
      }
      return;
    }
    const cfOn = Boolean(config.assistant.cfToken && config.assistant.cfAccountId);
    const ask = config.assistant.groqKey ? askGroq : cfOn ? askCloudflare : askGemini;
    const provider = config.assistant.groqKey ? 'groq' : cfOn ? 'cloudflare' : 'gemini';
    // Earlier Amharic turns make the small models answer English in broken Amharic, so leave them out.
    const plain = turns.filter((m) => !/[\u1200-\u137F]/.test(m.content));
    const reply = await ask(systemPrompt(), plain.slice(plain.findIndex((m) => m.role === 'user')));
    console.info(`[assistant] provider=${provider} elapsed_ms=${Date.now() - startedAt}`);
    res.json({ reply });
    return;
  }

  let r: Response;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(60_000),
      headers: { 'content-type': 'application/json', 'x-api-key': config.assistant.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: config.assistant.model, max_tokens: config.assistant.maxOutputTokens, system: systemPrompt(), messages: turns }),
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
  console.info(`[assistant] provider=anthropic elapsed_ms=${Date.now() - startedAt}`);
  res.json({ reply });
});
