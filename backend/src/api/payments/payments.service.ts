import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { type Actor, transition } from '@/api/orders/order-state-machine.js';
import { PromoCodesService } from '@/api/promo-codes/promo-codes.service.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { type PreparedRefund, RefundsService } from '@/api/refunds/refunds.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { type OrderStatus, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StripeService } from '@/infra/stripe/stripe.service.js';

export type PaymentView = { clientSecret: string };

type PayableOrder = { id: string; total: number; status: string };

type CancelChange = { actor: Actor; actorId?: string; reason: string };

const RECONCILE_AFTER_MS = 2 * 60_000;
const CANCEL_UNPAID_AFTER_MS = 30 * 60_000;
const SWEEP_BATCH = 100;
const ACCEPT_WITHIN_MS = 3 * 60_000;
const TIP_RECONCILE_WINDOW_MS = 24 * 60 * 60_000;

const UNAVAILABLE_ERRORS = new Set(['StripeConnectionError', 'StripeAPIError', 'StripeRateLimitError']);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly promoCodes: PromoCodesService,
    private readonly refunds: RefundsService,
    private readonly realtime: RealtimeService,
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

  async tipFor(user: AuthUser, orderId: string, amount: number): Promise<PaymentView> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, clientId: user.id }, select: { status: true } });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    if (order.status !== 'DELIVERED') {
      throw new AppException('ORDER_NOT_DELIVERED', HttpStatus.CONFLICT, { status: order.status });
    }
    const existing = await this.prisma.payment.findUnique({ where: { orderId_type: { orderId, type: 'TIP' } } });
    const intent = await this.withStripeLimits(() =>
      existing ? this.changeTip(existing, amount) : this.createTip(orderId, amount),
    );
    if (!intent.client_secret) throw new Error(`Payment intent ${intent.id} has no client secret`);
    return { clientSecret: intent.client_secret };
  }

  private async withStripeLimits<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === 'amount_too_small') {
        throw new AppException('AMOUNT_TOO_SMALL', HttpStatus.UNPROCESSABLE_ENTITY);
      }
      throw error;
    }
  }

  private async changeTip(
    payment: { id: string; status: string; amount: number; stripePaymentIntentId: string },
    amount: number,
  ): Promise<Stripe.PaymentIntent> {
    if (payment.status === 'SUCCEEDED') throw new AppException('TIP_ALREADY_PAID', HttpStatus.CONFLICT);
    const intent = await this.stripe.client.paymentIntents.retrieve(payment.stripePaymentIntentId);
    if (intent.status === 'succeeded' || intent.status === 'processing') {
      throw new AppException('TIP_ALREADY_PAID', HttpStatus.CONFLICT);
    }
    if (intent.amount === amount) return intent;
    const updated = await this.stripe.client.paymentIntents.update(intent.id, { amount });
    await this.prisma.payment.update({ where: { id: payment.id }, data: { amount, status: 'PENDING' } });
    return updated;
  }

  private async createTip(orderId: string, amount: number): Promise<Stripe.PaymentIntent> {
    const intent = await this.stripe.client.paymentIntents.create(
      {
        amount,
        currency: 'uah',
        automatic_payment_methods: { enabled: true },
        metadata: { orderId, type: 'TIP' },
      },
      { idempotencyKey: `order:${orderId}:tip:${amount}` },
    );
    try {
      await this.prisma.payment.create({ data: { orderId, type: 'TIP', stripePaymentIntentId: intent.id, amount } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
    }
    return intent;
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
      if (event.type === 'refund.updated') await this.refunds.applyStripeUpdate(tx, event.data.object);
      return null;
    });
    if (event.type === 'payment_intent.succeeded') await this.announcePayment(event.data.object.id);
    if (lateRefund) await this.refunds.send(lateRefund);
  }

  private async announcePayment(intentId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { stripePaymentIntentId: intentId },
      select: { orderId: true, type: true },
    });
    if (payment?.type === 'ORDER') await this.realtime.orderChanged(payment.orderId);
  }

  async reconcilePending(): Promise<void> {
    const payments = await this.prisma.payment.findMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        createdAt: { lt: new Date(Date.now() - RECONCILE_AFTER_MS) },
        OR: [
          { type: 'ORDER', order: { status: 'CREATED' } },
          { type: 'TIP', createdAt: { gt: new Date(Date.now() - TIP_RECONCILE_WINDOW_MS) } },
        ],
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
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    for (const order of orders) {
      await this.safely(order.id, () => this.cancelBeforePayment(order.id, { actor: 'SYSTEM', reason: 'unpaid' }));
    }
  }

  async cancelNotAccepted(): Promise<void> {
    const orders = await this.prisma.order.findMany({
      where: { status: 'PAID', acceptDeadline: { lt: new Date() } },
      select: { id: true },
      orderBy: { acceptDeadline: 'asc' },
      take: SWEEP_BATCH,
    });
    for (const order of orders) {
      await this.safely(order.id, async () => {
        const refund = await this.prisma.$transaction(async (tx) => {
          await transition(tx, { orderId: order.id, from: 'PAID', to: 'CANCELLED', actor: 'SYSTEM', reason: 'accept_timeout' });
          await this.promoCodes.release(tx, order.id);
          return this.refunds.prepareFull(tx, order.id, 'accept_timeout');
        });
        await this.realtime.orderChanged(order.id);
        if (refund) await this.refunds.send(refund);
      });
    }
  }

  private async syncIntent(intentId: string): Promise<Stripe.PaymentIntent> {
    const intent = await this.stripe.client.paymentIntents.retrieve(intentId);
    if (intent.status !== 'succeeded') return intent;
    const lateRefund = await this.prisma.$transaction((tx) => this.markOrderPaid(tx, intent));
    await this.announcePayment(intent.id);
    if (lateRefund) await this.refunds.send(lateRefund);
    return intent;
  }

  async cancelBeforePayment(orderId: string, change: CancelChange): Promise<'cancelled' | 'paid'> {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId_type: { orderId, type: 'ORDER' } },
      select: { stripePaymentIntentId: true },
    });
    if (payment) {
      const intent = await this.syncIntent(payment.stripePaymentIntentId);
      if (intent.status === 'succeeded') return 'paid';
      if (intent.status !== 'canceled') await this.stripe.client.paymentIntents.cancel(payment.stripePaymentIntentId);
    }
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'CREATED', to: 'CANCELLED', ...change });
      await tx.payment.updateMany({ where: { orderId, type: 'ORDER' }, data: { status: 'CANCELED' } });
      await this.promoCodes.release(tx, orderId);
    });
    await this.realtime.orderChanged(orderId);
    return 'cancelled';
  }

  private async safely(target: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.error({ target, err: error }, 'Payment sweep step failed');
    }
  }

  async markOrderPaid(tx: Prisma.TransactionClient, intent: Stripe.PaymentIntent): Promise<PreparedRefund | null> {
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
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: 'SUCCEEDED' } },
      data: { status: 'SUCCEEDED' },
    });
    if (payment.type === 'TIP') {
      if (changed.count === 1) await this.creditTip(tx, payment.orderId, payment.amount);
      return null;
    }

    const [order] = await tx.$queryRaw<{ status: OrderStatus; refundedTotal: number }[]>`
      SELECT status, "refundedTotal" FROM "Order" WHERE id = ${payment.orderId} FOR UPDATE
    `;
    if (order.status === 'CREATED') {
      await transition(tx, { orderId: payment.orderId, from: 'CREATED', to: 'PAID', actor: 'SYSTEM', reason: 'payment_succeeded' });
      const paidAt = new Date();
      await tx.order.update({
        where: { id: payment.orderId },
        data: { paidAt, acceptDeadline: new Date(paidAt.getTime() + ACCEPT_WITHIN_MS) },
      });
      return null;
    }
    if (order.status !== 'CANCELLED' || order.refundedTotal > 0) return null;
    return this.refunds.prepareFull(tx, payment.orderId, 'late_payment');
  }

  private async creditTip(tx: Prisma.TransactionClient, orderId: string, amount: number): Promise<void> {
    const { courierId } = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { courierId: true },
    });
    if (!courierId) return;
    await tx.courierProfile.update({ where: { userId: courierId }, data: { balance: { increment: amount } } });
  }

  private verify(rawBody: Buffer | undefined, signature: string | undefined): Stripe.Event {
    try {
      if (!rawBody || !signature) throw new Error('Missing body or signature');
      return this.stripe.constructEvent(rawBody, signature);
    } catch {
      throw new AppException('WEBHOOK_SIGNATURE_INVALID', HttpStatus.BAD_REQUEST);
    }
  }
}
