import { Dispute, DisputeReason } from '../models/Dispute';
import { EscrowOrder } from '../models/EscrowOrder';
import { completeOrder, refundOrder } from './escrowService';
import { notifyOrder } from './notify';
import { ApiError } from '../utils/http';

export interface OpenInput {
  reason: DisputeReason;
  description: string;
  evidenceLinks?: string[];
}

/**
 * Buyer reports a problem. In one guarded step the order moves TRANSFERRED -> DISPUTED (so a double click or a seller
 * racing the auto-release cannot both win) and the dispute record is created. Money stays locked.
 */
export async function openDispute(orderId: string, buyerId: string, input: OpenInput) {
  const order = await EscrowOrder.findById(orderId).lean();
  if (!order || String(order.buyer) !== buyerId) throw new ApiError(404, 'Order not found');
  const existing = await Dispute.findOne({ order: orderId }).lean();
  if (existing) throw new ApiError(409, 'A dispute is already open for this order');

  const moved = await EscrowOrder.findOneAndUpdate(
    { _id: orderId, status: 'TRANSFERRED' },
    { $set: { status: 'DISPUTED' }, $push: { timeline: { status: 'DISPUTED', at: new Date(), source: 'user', by: buyerId, note: input.reason } } },
    { returnDocument: 'after' },
  );
  if (!moved) throw new ApiError(409, 'A problem can only be reported after the seller reports the handover and before you confirm or the inspection window ends');

  const dispute = await Dispute.create({
    order: orderId,
    opener: buyerId,
    reason: input.reason,
    description: input.description,
    evidenceLinks: input.evidenceLinks ?? [],
    messages: [],
  });
  void notifyOrder(orderId, 'disputed');
  return dispute;
}

export async function addMessage(disputeId: string, userId: string, isAdmin: boolean, text: string) {
  const d = await Dispute.findById(disputeId);
  if (!d) throw new ApiError(404, 'Dispute not found');
  const order = await EscrowOrder.findById(d.order).select('buyer seller').lean();
  if (!order) throw new ApiError(404, 'Dispute not found');
  const isBuyer = String(order.buyer) === userId;
  const isSeller = String(order.seller) === userId;
  if (!isBuyer && !isSeller && !isAdmin) throw new ApiError(404, 'Dispute not found');
  if (d.status !== 'open') throw new ApiError(409, 'This dispute is already decided');
  if (d.messages.length >= 60) throw new ApiError(429, 'This dispute has too many messages. Wait for the team to review it.');
  const role = isAdmin ? 'admin' : isBuyer ? 'buyer' : 'seller';
  await Dispute.updateOne({ _id: disputeId, status: 'open' }, { $push: { messages: { by: userId, role, text, at: new Date() } } });
  return Dispute.findById(disputeId).lean();
}

/**
 * Administrator decision. 'refund' returns the buyer's full payment (price + fee) and relists the account;
 * 'release' pays the seller. Both reuse the audited, atomic escrow functions, so the ledger stays balanced.
 */
export async function resolveDispute(disputeId: string, adminId: string, decision: 'refund' | 'release', note: string) {
  const d = await Dispute.findById(disputeId).lean();
  if (!d) throw new ApiError(404, 'Dispute not found');
  if (d.status !== 'open') throw new ApiError(409, 'This dispute is already decided');
  const done = decision === 'refund' ? await refundOrder(String(d.order), adminId) : await completeOrder(String(d.order), 'admin', adminId);
  if (!done) throw new ApiError(409, 'The order is no longer in a state that can be decided');
  await Dispute.updateOne(
    { _id: disputeId, status: 'open' },
    { $set: { status: decision === 'refund' ? 'resolved_refund' : 'resolved_release', resolvedBy: adminId, resolvedAt: new Date(), resolutionNote: note } },
  );
  void notifyOrder(String(d.order), 'resolved', { note: decision === 'refund' ? 'Decision: buyer refunded.' : 'Decision: seller paid.' });
  return Dispute.findById(disputeId).lean();
}
