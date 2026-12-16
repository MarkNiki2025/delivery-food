import Stripe from 'stripe';
import { StripeService } from './stripe.service.js';

const WEBHOOK_SECRET = 'whsec_test_secret';

function signedPayload(secret: string) {
  const payload = JSON.stringify({ id: 'evt_test_1', object: 'event', type: 'payment_intent.succeeded', data: { object: {} } });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { rawBody: Buffer.from(payload), header };
}

describe('StripeService', () => {
  const stripe = new StripeService('sk_test_dummy', WEBHOOK_SECRET);

  it('accepts an event signed with the webhook secret', () => {
    const { rawBody, header } = signedPayload(WEBHOOK_SECRET);
    expect(stripe.constructEvent(rawBody, header)).toMatchObject({ id: 'evt_test_1', type: 'payment_intent.succeeded' });
  });

  it('rejects an event signed with another secret', () => {
    const { rawBody, header } = signedPayload('whsec_someone_else');
    expect(() => stripe.constructEvent(rawBody, header)).toThrow();
  });

  it('rejects a body changed after signing', () => {
    const { header } = signedPayload(WEBHOOK_SECRET);
    expect(() => stripe.constructEvent(Buffer.from('{"id":"evt_forged"}'), header)).toThrow();
  });
});
