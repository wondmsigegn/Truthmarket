import { Router } from 'express';
import { exportCsv, getCommissionSettings, payables, putCommissionSettings, reports, summary, transactions } from '../controllers/adminRevenueController';
import { ownerEarnings, recordOwnerWithdrawal, voidOwnerWithdrawal } from '../controllers/ownerEarningsController'; // tm-owner
import { adminList as listDisputes, adminResolve as resolveDispute } from '../controllers/disputeController';
import { adminListReceipts } from '../controllers/receiptController';
import { confirmManual, rejectManual } from '../controllers/manualPayController';
import { adminListReports, adminResolveReport } from '../controllers/reportController';
import { listAudit } from '../controllers/auditController';
import { suspendSeller } from '../controllers/sellerAdminController';
import { activateUser, listUsers, suspendUser } from '../controllers/userAdminController';
import { settingsStatus } from '../controllers/adminSettingsController';
import { listRefunds, markRefundReturned } from '../controllers/refundAdminController';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { adminAnalytics, parseRange } from '../services/adminAnalytics';
import { adminReply, adminThread, adminThreads } from '../controllers/supportController';
import { asyncHandler } from '../utils/http';

const router = Router();

/**
 * Private administrator API. The two guards come FIRST and apply to every route registered below them, so a route added
 * later cannot be left open by accident: no token -> 401, a buyer or seller token -> 403. The role is read from the database
 * on every request (see middleware/auth.ts), so a demoted admin loses access immediately.
 */
router.use(requireAuth, requireAdmin);
router.get('/refunds', listRefunds);
router.post('/refunds/:id/returned', markRefundReturned);

router.get('/analytics', asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await adminAnalytics(parseRange(req.query.range)));
}));
router.get('/support/threads', adminThreads);
router.get('/support/threads/:userId', adminThread);
router.post('/support/threads/:userId', adminReply);
router.get('/revenue/summary', summary);
router.get('/revenue/reports', reports);
router.get('/revenue/transactions', transactions);
router.get('/revenue/export.csv', exportCsv);
router.get('/revenue/payables', payables);
router.get('/revenue/owner', ownerEarnings); // tm-owner (admin only: the whole router is behind requireAuth + requireAdmin)
router.post('/revenue/owner', recordOwnerWithdrawal); // tm-owner
router.post('/revenue/owner/:id/void', voidOwnerWithdrawal); // tm-ownerundo
router.get('/audit', listAudit);
router.get('/receipts', adminListReceipts);
router.post('/manual-pay/:id/confirm', confirmManual);
router.post('/manual-pay/:id/reject', rejectManual);
router.get('/reports', adminListReports);
router.post('/reports/:id/resolve', adminResolveReport);
router.post('/sellers/:id/suspend', suspendSeller);
router.get('/users', listUsers);
router.post('/users/:id/suspend', suspendUser);
router.post('/users/:id/activate', activateUser);
router.get('/disputes', listDisputes);
router.post('/disputes/:id/resolve', resolveDispute);
router.get('/settings/status', settingsStatus);
router.get('/settings/commission', getCommissionSettings);
router.put('/settings/commission', putCommissionSettings);

export default router;
