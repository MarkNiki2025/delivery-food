import { HttpStatus } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';
import type { OrderStatus, OrderStatusHistory, Prisma, Role } from '@/generated/prisma/client.js';

export type Actor = Role | 'SYSTEM';

type Transition = { orderId: string; from: OrderStatus; to: OrderStatus; actor: Actor; actorId?: string; reason?: string; comment?: string };

const ADMIN_CANCELLABLE: OrderStatus[] = ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];

const TRANSITIONS: Partial<Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>>> = {
  CREATED: { PAID: ['SYSTEM'], CANCELLED: ['CLIENT', 'SYSTEM'] },
  PAID: { ACCEPTED: ['RESTAURANT'], REJECTED: ['RESTAURANT'], CANCELLED: ['CLIENT', 'SYSTEM', 'ADMIN'] },
  ACCEPTED: { PREPARING: ['SYSTEM'] },
  PREPARING: { READY: ['RESTAURANT'] },
  READY: { PICKED_UP: ['COURIER'] },
  PICKED_UP: { DELIVERED: ['COURIER'] },
};

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  if (to === 'CANCELLED' && actor === 'ADMIN' && ADMIN_CANCELLABLE.includes(from)) return true;
  return TRANSITIONS[from]?.[to]?.includes(actor) ?? false;
}

export async function transition(tx: Prisma.TransactionClient, change: Transition): Promise<OrderStatusHistory> {
  const { orderId, from, to, actor } = change;
  if (!canTransition(from, to, actor)) throw invalidTransition(from, to);
  const updated = await tx.$executeRaw`
    UPDATE "Order" SET status = ${to}::"OrderStatus", "updatedAt" = now()
    WHERE id = ${orderId} AND status = ${from}::"OrderStatus"`;
  if (updated === 0) throw invalidTransition(from, to);
  return tx.orderStatusHistory.create({
    data: {
      orderId,
      from,
      to,
      actorRole: actor === 'SYSTEM' ? null : actor,
      actorId: change.actorId,
      reason: change.reason,
      comment: change.comment,
    },
  });
}

function invalidTransition(from: OrderStatus, to: OrderStatus): AppException {
  return new AppException('INVALID_TRANSITION', HttpStatus.CONFLICT, { from, to });
}
