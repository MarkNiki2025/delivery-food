import type { ComplaintReason, ComplaintStatus, PrismaClient } from '../src/generated/prisma/client.js';
import { deliveryFee } from '../src/common/utils/delivery.js';
import { haversineMeters } from '../src/common/utils/geo.js';
import { kyivDayStart } from '../src/common/utils/kyiv-day.js';

const HISTORY_KEY_PREFIX = 'seed-history-';
const HISTORY_DAYS = 30;
const HISTORY_ORDERS = 200;
const CANCEL_SHARE = 0.08;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_WEIGHTS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 3, 6, 7, 5, 3, 3, 4, 7, 8, 7, 5, 3, 1];
const CLIENT_SPOTS = [
  { lat: 50.4474, lng: 30.5223, addressText: 'Хрещатик, 22' },
  { lat: 50.4423, lng: 30.5115, addressText: 'Володимирська, 60' },
  { lat: 50.4547, lng: 30.5038, addressText: 'Ярославів Вал, 15' },
  { lat: 50.4371, lng: 30.5196, addressText: 'Велика Васильківська, 72' },
];

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function pickHour(next: () => number): number {
  const total = HOUR_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  let roll = next() * total;
  for (const [hour, weight] of HOUR_WEIGHTS.entries()) {
    roll -= weight;
    if (roll < 0) return hour;
  }
  return 12;
}

export async function seedOrderHistory(prisma: PrismaClient): Promise<number> {
  const existing = await prisma.order.count({ where: { idempotencyKey: { startsWith: HISTORY_KEY_PREFIX } } });
  if (existing > 0) return 0;
  const client = await prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
  const couriers = await prisma.courierProfile.findMany({ select: { userId: true } });
  const restaurants = await prisma.restaurant.findMany({
    include: { menuItems: { where: { isAvailable: true }, orderBy: { sortOrder: 'asc' } } },
    orderBy: { slug: 'asc' },
  });
  const next = random(20261218);
  const todayStart = kyivDayStart(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }));

  for (let index = 0; index < HISTORY_ORDERS; index++) {
    const restaurant = restaurants[Math.floor(next() ** 1.6 * restaurants.length)];
    if (restaurant.menuItems.length === 0) continue;
    const dayOffset = Math.floor(next() * HISTORY_DAYS);
    const minute = Math.floor(next() * 60);
    const paidAt = new Date(
      todayStart.getTime() - dayOffset * DAY_MS + pickHour(next) * 3_600_000 + minute * 60_000,
    );
    if (paidAt.getTime() > Date.now()) continue;
    const spot = CLIENT_SPOTS[Math.floor(next() * CLIENT_SPOTS.length)];
    const lines = Array.from({ length: 1 + Math.floor(next() * 3) }, (_, sortOrder) => {
      const item = restaurant.menuItems[Math.floor(next() * restaurant.menuItems.length)];
      const quantity = 1 + Math.floor(next() * 2);
      return {
        menuItemId: item.id,
        name: item.name,
        unitPrice: item.price,
        quantity,
        options: [],
        lineTotal: item.price * quantity,
        sortOrder,
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const distance = Math.round(haversineMeters(restaurant, spot));
    const fee = deliveryFee(distance, restaurant.deliveryBaseFee, restaurant.deliveryPerKmFee);
    const cancelled = next() < CANCEL_SHARE;
    const courier = couriers[Math.floor(next() * couriers.length)];
    await prisma.order.create({
      data: {
        clientId: client.id,
        restaurantId: restaurant.id,
        status: cancelled ? 'CANCELLED' : 'DELIVERED',
        ...spot,
        distanceM: distance,
        subtotal,
        deliveryFee: fee,
        discount: 0,
        total: subtotal + fee,
        refundedTotal: cancelled ? subtotal + fee : 0,
        paidAt,
        courierId: cancelled ? null : courier?.userId,
        deliveredAt: cancelled ? null : new Date(paidAt.getTime() + (restaurant.avgPrepMinutes + 15) * 60_000),
        idempotencyKey: `${HISTORY_KEY_PREFIX}${index}`,
        createdAt: new Date(paidAt.getTime() - 60_000),
        items: { create: lines },
        history: {
          create: [
            { from: null, to: 'CREATED', createdAt: new Date(paidAt.getTime() - 60_000) },
            { from: 'CREATED', to: 'PAID', createdAt: paidAt },
            { from: 'PAID', to: cancelled ? 'CANCELLED' : 'DELIVERED', createdAt: paidAt },
          ],
        },
      },
    });
  }
  return HISTORY_ORDERS;
}

const SEED_COMPLAINTS: { reason: ComplaintReason; text: string; status: ComplaintStatus; resolution?: string }[] = [
  { reason: 'COLD_FOOD', text: 'Піца приїхала холодною, сир уже застиг.', status: 'OPEN' },
  { reason: 'LATE', text: 'Чекала майже годину, хоча обіцяли 35 хвилин.', status: 'OPEN' },
  { reason: 'WRONG_ITEMS', text: 'Замість Cola привезли Sprite.', status: 'OPEN' },
  { reason: 'COURIER', text: "Кур'єр не піднявся на поверх, довелося спускатися.", status: 'OPEN' },
  {
    reason: 'LATE',
    text: 'Замовлення запізнилося на 40 хвилин.',
    status: 'RESOLVED',
    resolution: 'Перепрошуємо, нарахували промокод на наступне замовлення.',
  },
  {
    reason: 'OTHER',
    text: 'Не сподобався смак соусу.',
    status: 'REJECTED',
    resolution: 'Страва приготована за рецептом, підстав для компенсації немає.',
  },
];

export async function seedComplaints(prisma: PrismaClient): Promise<number> {
  const seeded = await prisma.complaint.findMany({
    where: { text: { in: SEED_COMPLAINTS.map((complaint) => complaint.text) } },
    select: { text: true },
  });
  const missing = SEED_COMPLAINTS.filter((complaint) => !seeded.some((row) => row.text === complaint.text));
  if (missing.length === 0) return 0;
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@quickbite.test' } });
  const orders = await prisma.order.findMany({
    where: { idempotencyKey: { startsWith: HISTORY_KEY_PREFIX }, status: 'DELIVERED', complaint: null },
    orderBy: { deliveredAt: 'desc' },
    take: missing.length,
    select: { id: true, clientId: true, deliveredAt: true },
  });
  for (const [index, order] of orders.entries()) {
    const { resolution, ...complaint } = missing[index];
    const createdAt = new Date((order.deliveredAt ?? new Date()).getTime() + 30 * 60_000);
    const resolved = complaint.status !== 'OPEN';
    await prisma.complaint.create({
      data: {
        ...complaint,
        orderId: order.id,
        clientId: order.clientId,
        createdAt,
        resolution: resolution ?? null,
        resolvedById: resolved ? admin.id : null,
        resolvedAt: resolved ? new Date(createdAt.getTime() + 2 * 3_600_000) : null,
      },
    });
  }
  return orders.length;
}

