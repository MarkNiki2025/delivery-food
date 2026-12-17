import type Stripe from 'stripe';
import { StripeService } from '@/infra/stripe/stripe.service.js';

export const TEST_WEBHOOK_SECRET = 'whsec_test_secret';

type StoredIntent = Pick<Stripe.PaymentIntent, 'id' | 'client_secret' | 'amount' | 'currency' | 'status' | 'metadata'>;

export function createFakeStripe() {
  const intents = new Map<string, StoredIntent>();
  const byIdempotencyKey = new Map<string, string>();
  const service = new StripeService('sk_test_dummy', TEST_WEBHOOK_SECRET);

  const create = vi.fn(
    async (params: Stripe.PaymentIntentCreateParams, options?: Stripe.RequestOptions): Promise<StoredIntent> => {
      const known = options?.idempotencyKey && byIdempotencyKey.get(options.idempotencyKey);
      if (known) return intents.get(known)!;
      const id = `pi_test_${intents.size + 1}`;
      const intent: StoredIntent = {
        id,
        client_secret: `${id}_secret_test`,
        amount: params.amount,
        currency: params.currency,
        status: 'requires_payment_method',
        metadata: (params.metadata ?? {}) as Stripe.Metadata,
      };
      intents.set(id, intent);
      if (options?.idempotencyKey) byIdempotencyKey.set(options.idempotencyKey, id);
      return intent;
    },
  );
  const retrieve = vi.fn(async (id: string): Promise<StoredIntent> => {
    const intent = intents.get(id);
    if (!intent) throw new Error(`No such payment_intent: ${id}`);
    return intent;
  });

  const cancel = vi.fn(async (id: string): Promise<StoredIntent> => {
    const intent = await retrieve(id);
    intent.status = 'canceled';
    return intent;
  });

  const update = vi.fn(async (id: string, params: Stripe.PaymentIntentUpdateParams): Promise<StoredIntent> => {
    const intent = await retrieve(id);
    if (params.amount !== undefined) intent.amount = params.amount;
    return intent;
  });

  const createRefund = vi.fn(async (params: Stripe.RefundCreateParams, _options?: Stripe.RequestOptions) => ({
    id: `re_test_${createRefund.mock.calls.length}`,
    amount: params.amount,
    payment_intent: params.payment_intent,
    status: 'succeeded' as const,
  }));

  Object.assign(service.client.paymentIntents, { create, retrieve, cancel, update });
  Object.assign(service.client.refunds, { create: createRefund });

  const signed = (event: Record<string, unknown>) => {
    const payload = JSON.stringify(event);
    const signature = service.client.webhooks.generateTestHeaderString({
      payload,
      secret: TEST_WEBHOOK_SECRET,
    });
    return { payload, signature };
  };

  const reset = () => {
    intents.clear();
    byIdempotencyKey.clear();
    create.mockClear();
    retrieve.mockClear();
    cancel.mockClear();
    update.mockClear();
    createRefund.mockClear();
  };

  return {
    service,
    intents,
    paymentIntents: { create, retrieve, cancel, update },
    refunds: { create: createRefund },
    signed,
    reset,
  };
}

export type FakeStripe = ReturnType<typeof createFakeStripe>;
