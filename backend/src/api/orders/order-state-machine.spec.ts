import { canTransition, type Actor } from './order-state-machine.js';
import type { OrderStatus } from '@/generated/prisma/client.js';

const ALLOWED: [OrderStatus, OrderStatus, Actor][] = [
  ['CREATED', 'PAID', 'SYSTEM'],
  ['CREATED', 'CANCELLED', 'CLIENT'],
  ['CREATED', 'CANCELLED', 'SYSTEM'],
  ['PAID', 'ACCEPTED', 'RESTAURANT'],
  ['PAID', 'REJECTED', 'RESTAURANT'],
  ['PAID', 'CANCELLED', 'CLIENT'],
  ['PAID', 'CANCELLED', 'SYSTEM'],
  ['PAID', 'CANCELLED', 'ADMIN'],
  ['ACCEPTED', 'PREPARING', 'SYSTEM'],
  ['PREPARING', 'READY', 'RESTAURANT'],
  ['READY', 'PICKED_UP', 'COURIER'],
  ['PICKED_UP', 'DELIVERED', 'COURIER'],
  ['ACCEPTED', 'CANCELLED', 'ADMIN'],
  ['PREPARING', 'CANCELLED', 'ADMIN'],
  ['READY', 'CANCELLED', 'ADMIN'],
  ['PICKED_UP', 'CANCELLED', 'ADMIN'],
];

const STATUSES: OrderStatus[] = ['CREATED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'REJECTED'];
const ACTORS: Actor[] = ['CLIENT', 'RESTAURANT', 'COURIER', 'ADMIN', 'SYSTEM'];

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s → %s by %s', (from, to, actor) => {
    expect(canTransition(from, to, actor)).toBe(true);
  });

  it('allows nothing outside the design table', () => {
    const allowed = new Set(ALLOWED.map((row) => row.join('>')));
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        for (const actor of ACTORS) {
          expect(canTransition(from, to, actor), `${from} → ${to} by ${actor}`).toBe(allowed.has([from, to, actor].join('>')));
        }
      }
    }
  });

  it('never lets a browser mark an order paid', () => {
    expect(canTransition('CREATED', 'PAID', 'CLIENT')).toBe(false);
  });

  it.each(['DELIVERED', 'CANCELLED', 'REJECTED'] as OrderStatus[])('treats %s as final', (from) => {
    for (const to of STATUSES) for (const actor of ACTORS) expect(canTransition(from, to, actor)).toBe(false);
  });
});
