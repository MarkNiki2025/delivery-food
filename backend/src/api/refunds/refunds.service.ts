import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type Stripe from 'stripe';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import type { Prisma, RefundStatus } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StripeService } from '@/infra/stripe/stripe.service.js';

export type RefundView = { id: string; amount: number; reason: string; status: RefundStatus; createdAt: Date };

export type PreparedRefund = { id: string; orderId: string; amount: number; stripePaymentIntentId: string };

type RefundRequest = { orderId: string; amount: number; reason: string; actor?: AuthUser };

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
  ) {}

  async refund(request: RefundRequest): Promise<RefundView> {
    const prepared = await this.prisma.$transaction((tx) => this.prepare(tx, request));
    const view = await this.send(prepared);
    if (view.status === 'FAILED') throw new AppException('REFUND_FAILED', HttpStatus.BAD_GATEWAY, { refundId: view.id });
    return view;
  }

  async prepareFull(tx: Prisma.TransactionClient, orderId: string, reason: string): Promise<PreparedRefund | null> {
    const { paid, refundedTotal } = await this.lockOrder(tx, orderId);
    const amount = paid - refundedTotal;
    if (amount <= 0) return null;
    return this.prepare(tx, { orderId, amount, reason });
  }

  async send(prepared: PreparedRefund): Promise<RefundView> {
    try {
      const sent = await this.stripe.client.refunds.create(
        { payment_intent: prepared.stripePaymentIntentId, amount: prepared.amount },
        { idempotencyKey: `refund:${prepared.id}` },
      );
      if (sent.status === 'failed' || sent.status === 'canceled') throw new Error(`Refund ${sent.id} is ${sent.status}`);
      return toView(
        await this.prisma.refund.update({
          where: { id: prepared.id },
          data: { stripeRefundId: sent.id, status: sent.status === 'succeeded' ? 'SUCCEEDED' : 'PENDING' },
        }),
      );
    } catch (error) {
      this.logger.error({ refundId: prepared.id, err: error }, 'Refund failed');
      return toView(await this.markFailed(prepared.id));
    }
  }

  async applyStripeUpdate(tx: Prisma.TransactionClient, refund: Stripe.Refund): Promise<void> {
    if (refund.status === 'succeeded') {
      await tx.refund.updateMany({ where: { stripeRefundId: refund.id, status: 'PENDING' }, data: { status: 'SUCCEEDED' } });
      return;
    }
    if (refund.status !== 'failed' && refund.status !== 'canceled') return;
    const current = await tx.refund.findUnique({ where: { stripeRefundId: refund.id } });
    if (!current || current.status === 'FAILED') return;
    await tx.refund.update({ where: { id: current.id }, data: { status: 'FAILED' } });
    await tx.order.update({ where: { id: current.orderId }, data: { refundedTotal: { decrement: current.amount } } });
  }

  private async prepare(tx: Prisma.TransactionClient, request: RefundRequest): Promise<PreparedRefund> {
    const { paid, refundedTotal, paymentId, stripePaymentIntentId } = await this.lockOrder(tx, request.orderId);
    if (!paymentId || refundedTotal + request.amount > paid) {
      throw new AppException('REFUND_EXCEEDS_PAID', HttpStatus.CONFLICT, { paid, refunded: refundedTotal });
    }
    const refund = await tx.refund.create({
      data: {
        orderId: request.orderId,
        paymentId,
        amount: request.amount,
        reason: request.reason,
        createdById: request.actor?.id,
      },
    });
    await tx.order.update({ where: { id: request.orderId }, data: { refundedTotal: { increment: request.amount } } });
    if (request.actor?.role === 'ADMIN') {
      await tx.adminAction.create({
        data: {
          adminId: request.actor.id,
          action: 'order.refund',
          targetType: 'order',
          targetId: request.orderId,
          payload: { refundId: refund.id, amount: request.amount, reason: request.reason },
        },
      });
    }
    return { id: refund.id, orderId: request.orderId, amount: request.amount, stripePaymentIntentId };
  }

  private async lockOrder(tx: Prisma.TransactionClient, orderId: string) {
    const [order] = await tx.$queryRaw<{ refundedTotal: number }[]>`
      SELECT "refundedTotal" FROM "Order" WHERE id = ${orderId} FOR UPDATE
    `;
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const payment = await tx.payment.findUnique({ where: { orderId_type: { orderId, type: 'ORDER' } } });
    const succeeded = payment?.status === 'SUCCEEDED' ? payment : null;
    return {
      refundedTotal: order.refundedTotal,
      paid: succeeded?.amount ?? 0,
      paymentId: succeeded?.id ?? null,
      stripePaymentIntentId: succeeded?.stripePaymentIntentId ?? '',
    };
  }

  private async markFailed(refundId: string) {
    return this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.update({ where: { id: refundId }, data: { status: 'FAILED' } });
      await tx.order.update({ where: { id: refund.orderId }, data: { refundedTotal: { decrement: refund.amount } } });
      return refund;
    });
  }
}

function toView(refund: { id: string; amount: number; reason: string; status: RefundStatus; createdAt: Date }): RefundView {
  return { id: refund.id, amount: refund.amount, reason: refund.reason, status: refund.status, createdAt: refund.createdAt };
}
