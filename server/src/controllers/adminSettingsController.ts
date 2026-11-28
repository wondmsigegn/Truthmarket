import { Request, Response } from 'express';
import { autoPayoutsOn, autoRefundsOn, config, paymentsMode } from '../config';
import { getRates } from '../services/settings';
import { asyncHandler } from '../utils/http';

/**
 * GET /api/admin/settings/status (admin)
 * A read-only picture of how this server is set up. Only on/off answers and plain numbers: no key, token or secret is ever returned.
 * Values are changed in the Render environment (or, for the commission rates, in Commission & Revenue).
 */
export const settingsStatus = asyncHandler(async (_req: Request, res: Response) => {
  const rates = await getRates();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    payments: { mode: paymentsMode(), chapaKeySet: !!config.chapa.secretKey, webhookSecretSet: !!config.chapa.webhookSecret, autoPayouts: autoPayoutsOn(), autoRefunds: autoRefundsOn() },
    rates: { sellerCommissionRate: rates.sellerCommissionRate, buyerFeeRate: rates.buyerFeeRate },
    listings: { autoApprove: config.listingAutoApprove, dailyLimit: config.listingDailyLimit, reportAutoHideAt: config.reports.autoHideAt },
    escrow: { inspectionHours: Math.round(config.inspectionMs / 3_600_000), pendingMinutes: Math.round(config.pendingTtlMs / 60_000), autoRelease: config.autoRelease.mode, autoReleaseMaxETB: config.autoRelease.maxETB },
    security: { adminTwoFactorRequired: config.adminTwoFactorRequired, kycAutoApprove: config.kyc.autoApprove },
    payouts: { minWithdrawalETB: config.payout.minETB, newAccountHoldHours: Math.round(config.payout.newAccountHoldMs / 3_600_000) },
    messaging: { smsProvider: config.sms.provider, notifySms: config.notify.sms, emailProvider: config.email.provider, telegramBot: !!(config.notify.telegramBotToken && config.notify.telegramAdminChatId) },
    assistant: { on: !!config.assistant.apiKey },
    isProd: config.isProd,
  });
});
