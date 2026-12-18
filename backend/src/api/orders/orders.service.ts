import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CourierShiftService } from '@/api/courier-shift/courier-shift.service.js';
import { FxService } from '@/api/fx/fx.service.js';
import { PaymentsService } from '@/api/payments/payments.service.js';
import { PricingService } from '@/api/pricing/pricing.service.js';
import { PromoCodesService } from '@/api/promo-codes/promo-codes.service.js';
import type { PromoError } from '@/api/promo-codes/promo-rules.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { RefundsService } from '@/api/refunds/refunds.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { afterCursor, type CursorPage, toCursorPage } from '@/common/pagination/cursor.js';
import { travelMinutes } from '@/common/utils/delivery.js';
import { haversineMeters } from '@/common/utils/geo.js';
import { type OrderStatus, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { RedisService } from '@/infra/redis/redis.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import type { ListOrdersDto } from './dto/list-orders.dto.js';
import { transition } from './order-state-machine.js';
import type { OrderItemView, OrderListItemView, OrderView, PlacedOrderView } from './orders.types.js';

const ORDER_WITH_ITEMS = {
  items: { orderBy: { sortOrder: 'asc' } },
  restaurant: { select: { name: true, lat: true, lng: true } },
  history: { orderBy: { id: 'desc' }, take: 1, select: { id: true } },
  courier: { select: { name: true } },
} satisfies Prisma.OrderInclude;

type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof ORDER_WITH_ITEMS }>;

const ON_THE_WAY: OrderStatus[] = ['PREPARING', 'READY', 'PICKED_UP'];

const PROMO_CONFLICTS: PromoError[] = ['PROMO_ALREADY_USED', 'PROMO_LIMIT_REACHED'];

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly promoCodes: PromoCodesService,
    private readonly payments: PaymentsService,
    private readonly refunds: RefundsService,
    private readonly fx: FxService,
    private readonly shift: CourierShiftService,
    private readonly realtime: RealtimeService,
    private readonly redis: RedisService,
  ) {}

  async create(user: AuthUser, key: string, dto: CreateOrderDto): Promise<{ order: PlacedOrderView; created: boolean }> {
    const { order, created } = await this.findOrCreate(user, key, dto);
    return { order: { ...order, payment: await this.payments.paymentFor(order) }, created };
  }

  private async findOrCreate(user: AuthUser, key: string, dto: CreateOrderDto): Promise<{ order: OrderView; created: boolean }> {
    const existing = await this.findByKey(user.id, key);
    if (existing) return { order: existing, created: false };
    const currency = await this.fx.snapshot(dto.displayCurrency);
    try {
      const order = await this.prisma.$transaction((tx) => this.createInTransaction(tx, user, key, dto, currency));
      return { order: toView(order), created: true };
    } catch (error) {
      const winner = await this.findByKey(user.id, key);
      if (winner) return { order: winner, created: false };
      throw error;
    }
  }

  async cancel(user: AuthUser, id: string): Promise<OrderView> {
    const order = await this.prisma.order.findFirst({ where: { id, clientId: user.id }, select: { status: true } });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const change = { actor: 'CLIENT' as const, actorId: user.id, reason: 'client_cancelled' };
    let status = order.status;
    if (status === 'CREATED' && (await this.payments.cancelBeforePayment(id, change)) === 'paid') status = 'PAID';
    else if (status === 'CREATED') return this.findVisible(user, id);
    if (status !== 'PAID') throw new AppException('ORDER_NOT_CANCELLABLE', HttpStatus.CONFLICT, { status });

    const refund = await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId: id, from: 'PAID', to: 'CANCELLED', ...change });
      await this.promoCodes.release(tx, id);
      return this.refunds.prepareFull(tx, id, change.reason);
    });
    await this.realtime.orderChanged(id);
    if (refund) await this.refunds.send(refund);
    return this.findVisible(user, id);
  }

  async listOwn(user: AuthUser, query: ListOrdersDto): Promise<CursorPage<OrderListItemView>> {
    const rows = await this.prisma.order.findMany({
      where: {
        clientId: user.id,
        ...(query.status && { status: { in: query.status } }),
        ...afterCursor(query.cursor),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: {
        id: true,
        number: true,
        status: true,
        total: true,
        refundedTotal: true,
        displayCurrency: true,
        fxRate: true,
        acceptDeadline: true,
        createdAt: true,
        restaurant: { select: { name: true, slug: true, imageUrl: true } },
        items: { select: { quantity: true } },
      },
    });
    const page = toCursorPage(rows, query.limit);
    return {
      items: page.items.map(({ items, ...order }) => ({
        ...order,
        itemsCount: items.reduce((sum, item) => sum + item.quantity, 0),
      })),
      nextCursor: page.nextCursor,
    };
  }

  async track(user: AuthUser, id: string): Promise<{ points: { lat: number; lng: number }[] }> {
    await this.findVisible(user, id);
    const raw = await this.redis.client.lrange(`order:${id}:track`, 0, -1);
    return {
      points: raw.map((entry) => {
        const [lng, lat] = entry.split(',').map(Number);
        return { lat, lng };
      }),
    };
  }

  async findVisible(user: AuthUser, id: string): Promise<OrderView> {
    const visibleTo: Record<AuthUser['role'], Prisma.OrderWhereInput | null> = {
      CLIENT: { clientId: user.id },
      RESTAURANT: { restaurant: { ownerId: user.id } },
      ADMIN: {},
      COURIER: { courierId: user.id },
    };
    const scope = visibleTo[user.role];
    const order = scope && (await this.prisma.order.findFirst({ where: { id, ...scope }, include: ORDER_WITH_ITEMS }));
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const view = toView(order);
    const seesEarning = user.role === 'COURIER' || user.role === 'ADMIN';
    return {
      ...view,
      courier: await this.withPosition(view, order.courierId),
      courierEarning: seesEarning ? order.courierEarning : null,
    };
  }

  private async withPosition(view: OrderView, courierId: string | null): Promise<OrderView['courier']> {
    if (!view.courier || !courierId || !ON_THE_WAY.includes(view.status)) return view.courier;
    const position = await this.shift.position(courierId);
    if (!position) return view.courier;
    const etaMinutes = view.status === 'PICKED_UP' ? travelMinutes(haversineMeters(position, view)) : null;
    return { ...view.courier, ...position, etaMinutes };
  }

  private async findByKey(clientId: string, idempotencyKey: string): Promise<OrderView | null> {
    const order = await this.prisma.order.findUnique({
      where: { clientId_idempotencyKey: { clientId, idempotencyKey } },
      include: ORDER_WITH_ITEMS,
    });
    return order && toView(order);
  }

  private async createInTransaction(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    key: string,
    dto: CreateOrderDto,
    currency: { displayCurrency: string; fxRate: number | null },
  ): Promise<OrderWithItems> {
    const quote = await this.pricing.quote(user.id, dto, tx);
    if (quote.promo && !quote.promo.applied) {
      const status = PROMO_CONFLICTS.includes(quote.promo.error) ? HttpStatus.CONFLICT : HttpStatus.UNPROCESSABLE_ENTITY;
      throw new AppException(quote.promo.error, status);
    }
    const promoCode = quote.promo
      ? await tx.promoCode.findUniqueOrThrow({ where: { code: quote.promo.code }, select: { id: true } })
      : null;

    const order = await tx.order.create({
      data: {
        clientId: user.id,
        restaurantId: quote.restaurantId,
        idempotencyKey: key,
        addressText: dto.addressText,
        addressApartment: dto.addressApartment,
        addressComment: dto.addressComment,
        lat: dto.location.lat,
        lng: dto.location.lng,
        distanceM: quote.distanceM,
        subtotal: quote.subtotal,
        deliveryFee: quote.deliveryFee,
        discount: quote.discount,
        total: quote.total,
        promoCodeId: promoCode?.id,
        ...currency,
        items: {
          create: quote.lines.map((line, index) => ({
            menuItemId: line.menuItemId,
            name: line.name,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            options: line.options.map((option) => ({ name: option.name, priceDelta: option.priceDelta })),
            lineTotal: line.lineTotal,
            sortOrder: index,
          })),
        },
        history: { create: { from: null, to: 'CREATED', actorId: user.id, actorRole: user.role } },
      },
      include: ORDER_WITH_ITEMS,
    });
    if (promoCode) {
      await this.promoCodes.redeem(tx, { promoCodeId: promoCode.id, userId: user.id, orderId: order.id });
    }
    return order;
  }
}

function toView(order: OrderWithItems): OrderView {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    restaurantId: order.restaurantId,
    restaurant: order.restaurant,
    addressText: order.addressText,
    addressApartment: order.addressApartment,
    addressComment: order.addressComment,
    lat: order.lat,
    lng: order.lng,
    distanceM: order.distanceM,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    refundedTotal: order.refundedTotal,
    displayCurrency: order.displayCurrency,
    fxRate: order.fxRate,
    acceptDeadline: order.acceptDeadline,
    historyId: String(order.history[0]?.id ?? 0n),
    courier: order.courier && { name: order.courier.name, lat: null, lng: null, etaMinutes: null },
    courierEarning: null,
    items: order.items.map(
      (item): OrderItemView => ({
        name: item.name,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        options: item.options as OrderItemView['options'],
        lineTotal: item.lineTotal,
      }),
    ),
    createdAt: order.createdAt,
  };
}
