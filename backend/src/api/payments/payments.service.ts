import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { transition } from '@/api/orders/order-state-machine.js';
import { PromoCodesService } from '@/api/promo-codes/promo-codes.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { type OrderStatus, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StripeService } from '@/infra/stripe/stripe.service.js';

export type PaymentView = { clientSecret: string };

type PayableOrder = { id: string; total: number; status: string };

type LateRefund = { id: string; amount: number; stripePaymentIntentId: string; orderId: string };

const RECONCILE_AFTER_MS = 2 * 60_000;
const CANCEL_UNPAID_AFTER_MS = 30 * 60_000;
const SWEEP_BATCH = 100;

const UNAVAILABLE_ERRORS = new Set(['StripeConnectionError', 'StripeAPIError', 'StripeRateLimitError']);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly promoCodes: PromoCodesService,
  ) {}

  async paymentFor(order: PayableOrder): Promise<PaymentView | null> {
    if (order.status !== 'CREATED') return null;
    try {
      return await this.ensureOrderPayment(order);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeError && UNAVAILABLE_ERRORS.has(error.type)) {
        throw new AppException('PAYMENT_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
      }
      throw error;
    }
  }

  async clientSecretFor(user: AuthUser, orderId: string): Promise<PaymentView> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, clientId: user.id },
      select: { id: true, total: true, status: true },
    });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const payment = await this.paymentFor(order);
    if (!payment) throw new AppException('ORDER_NOT_PAYABLE', HttpStatus.CONFLICT, { status: order.status });
    return payment;
  }

  private async ensureOrderPayment(order: PayableOrder): Promise<PaymentView> {
    const existing = await this.prisma.payment.findUnique({
      where: { orderId_type: { orderId: order.id, type: 'ORDER' } },
      select: { stripePaymentIntentId: true },
    });
    const intent = existing
      ? await this.stripe.client.paymentIntents.retrieve(existing.stripePaymentIntentId)
      : await this.createIntent(order);
    if (!intent.client_secret) throw new Error(`Payment intent ${intent.id} has no client secret`);
    return { clientSecret: intent.client_secret };
  }

  private async createIntent(order: PayableOrder): Promise<Stripe.PaymentIntent> {
    const intent = await this.stripe.client.paymentIntents.create(
      {
        amount: order.total,
        currency: 'uah',
        automatic_payment_methods: { enabled: true },
        metadata: { orderId: order.id, type: 'ORDER' },
      },
      { idempotencyKey: `order:${order.id}:payment` },
    );
    try {
      await this.prisma.payment.create({
        data: { orderId: order.id, type: 'ORDER', stripePaymentIntentId: intent.id, amount: order.total },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
    }
    return intent;
  }

  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    const event = this.verify(rawBody, signature);
    const lateRefund = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.stripeEvent.createMany({ data: { id: event.id, type: event.type }, skipDuplicates: true });
      if (count === 0) return null;
      if (event.type === 'payment_intent.succeeded') return this.markOrderPaid(tx, event.data.object);
      if (event.type === 'payment_intent.payment_failed') {
        await tx.payment.updateMany({
          where: { stripePaymentIntentId: event.data.object.id, status: 'PENDING' },
          data: { status: 'FAILED' },
        });
      }
      return null;
    });
    if (lateRefund) await this.sendRefund(lateRefund);
  }

  async reconcilePending(): Promise<void> {
    const payments = await this.prisma.payment.findMany({
      where: {
        type: 'ORDER',
        status: { in: ['PENDING', 'FAILED'] },
        createdAt: { lt: new Date(Date.now() - RECONCILE_AFTER_MS) },
        order: { status: 'CREATED' },
      },
      select: { stripePaymentIntentId: true },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    for (const payment of payments) {
      await this.safely(payment.stripePaymentIntentId, () => this.syncIntent(payment.stripePaymentIntentId));
    }
  }

  async cancelUnpaid(): Promise<void> {
    const orders = await this.prisma.order.findMany({
      where: { status: 'CREATED', createdAt: { lt: new Date(Date.now() - CANCEL_UNPAID_AFTER_MS) } },
      select: { id: true, payments: { where: { type: 'ORDER' }, select: { stripePaymentIntentId: true } } },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    for (const order of orders) {
      await this.safely(order.id, () => this.cancelOrder(order.id, order.payments[0]?.stripePaymentIntentId));
    }
  }

  private async syncIntent(intentId: string): Promise<Stripe.PaymentIntent> {
    const intent = await this.stripe.client.paymentIntents.retrieve(intentId);
    if (intent.status !== 'succeeded') return intent;
    const lateRefund = await this.prisma.$transaction((tx) => this.markOrderPaid(tx, intent));
    if (lateRefund) await this.sendRefund(lateRefund);
    return intent;
  }

  private async cancelOrder(orderId: string, intentId: string | undefined): Promise<void> {
    if (intentId) {
      const intent = await this.syncIntent(intentId);
      if (intent.status === 'succeeded') return;
      if (intent.status !== 'canceled') await this.stripe.client.paymentIntents.cancel(intentId);
    }
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'CREATED', to: 'CANCELLED', actor: 'SYSTEM', reason: 'unpaid' });
      await tx.payment.updateMany({ where: { orderId, type: 'ORDER' }, data: { status: 'CANCELED' } });
      await this.promoCodes.release(tx, orderId);
    });
  }

  private async safely(target: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.error({ target, err: error }, 'Payment sweep step failed');
    }
  }

  async markOrderPaid(tx: Prisma.TransactionClient, intent: Stripe.PaymentIntent): Promise<LateRefund | null> {
    const payment = await tx.payment.findUnique({ where: { stripePaymentIntentId: intent.id } });
    if (!payment) {
      this.logger.warn({ paymentIntentId: intent.id }, 'Payment intent is not known');
      return null;
    }
    if (intent.amount !== payment.amount || intent.currency !== 'uah') {
      this.logger.error(
        { paymentIntentId: intent.id, expected: payment.amount, received: intent.amount, currency: intent.currency },
        'Payment intent amount does not match the payment',
      );
      return null;
    }
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED' } });
    if (payment.type !== 'ORDER') return null;

    const [order] = await tx.$queryRaw<{ status: OrderStatus; refundedTotal: number }[]>`
      SELECT status, "refundedTotal" FROM "Order" WHERE id = ${payment.orderId} FOR UPDATE
    `;
    if (order.status === 'CREATED') {
      await transition(tx, { orderId: payment.orderId, from: 'CREATED', to: 'PAID', actor: 'SYSTEM', reason: 'payment_succeeded' });
      await tx.order.update({ where: { id: payment.orderId }, data: { paidAt: new Date() } });
      return null;
    }
    if (order.status !== 'CANCELLED' || order.refundedTotal > 0) return null;

    const refund = await tx.refund.create({
      data: { orderId: payment.orderId, paymentId: payment.id, amount: payment.amount, reason: 'late_payment' },
    });
    await tx.order.update({ where: { id: payment.orderId }, data: { refundedTotal: { increment: payment.amount } } });
    return { id: refund.id, amount: refund.amount, stripePaymentIntentId: intent.id, orderId: payment.orderId };
  }

  private verify(rawBody: Buffer | undefined, signature: string | undefined): Stripe.Event {
    try {
      if (!rawBody || !signature) throw new Error('Missing body or signature');
      return this.stripe.constructEvent(rawBody, signature);
    } catch {
      throw new AppException('WEBHOOK_SIGNATURE_INVALID', HttpStatus.BAD_REQUEST);
    }
  }

  private async sendRefund(refund: LateRefund): Promise<void> {
    try {
      const sent = await this.stripe.client.refunds.create(
        { payment_intent: refund.stripePaymentIntentId, amount: refund.amount },
        { idempotencyKey: `refund:${refund.id}` },
      );
      if (sent.status === 'failed' || sent.status === 'canceled') throw new Error(`Refund ${sent.id} is ${sent.status}`);
      await this.prisma.refund.update({
        where: { id: refund.id },
        data: { stripeRefundId: sent.id, status: sent.status === 'succeeded' ? 'SUCCEEDED' : 'PENDING' },
      });
    } catch (error) {
      this.logger.error({ refundId: refund.id, err: error }, 'Refund failed');
      await this.prisma.$transaction([
        this.prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED' } }),
        this.prisma.order.update({ where: { id: refund.orderId }, data: { refundedTotal: { decrement: refund.amount } } }),
      ]);
    }
  }
}
