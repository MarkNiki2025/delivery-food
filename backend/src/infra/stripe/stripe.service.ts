import Stripe from 'stripe';

export class StripeService {
  readonly client: Stripe;

  constructor(
    secretKey: string,
    private readonly webhookSecret: string,
  ) {
    this.client = new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 10_000 });
  }

  constructEvent(rawBody: Buffer, signature: string): Stripe.Event {
    return this.client.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
  }
}
