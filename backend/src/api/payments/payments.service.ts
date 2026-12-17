import { HttpStatus, Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StripeService } from '@/infra/stripe/stripe.service.js';

export type PaymentView = { clientSecret: string };

type PayableOrder = { id: string; total: number; status: string };

const UNAVAILABLE_ERRORS = new Set(['StripeConnectionError', 'StripeAPIError', 'StripeRateLimitError']);

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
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
}
