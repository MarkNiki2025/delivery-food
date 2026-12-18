import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import { PrismaClient, PromoType, Role } from '../src/generated/prisma/client.js';
import { seedComplaints, seedOrderHistory } from './seed-history.js';
import { type SeedOptions, seedRestaurants } from './seed-restaurants.js';

type SeedUser = { email: string; name: string; role: Role };

const COURIER_VEHICLES: Record<string, string> = {
  'maksym@quickbite.test': 'bicycle',
  'ihor@quickbite.test': 'scooter',
  'andrii@quickbite.test': 'car',
  'oksana@quickbite.test': 'bicycle',
  'taras@quickbite.test': 'scooter',
};

const USERS: SeedUser[] = [
  { email: 'admin@quickbite.test', name: 'Адмін', role: Role.ADMIN },
  { email: 'olena@quickbite.test', name: 'Олена', role: Role.CLIENT },
  { email: 'napoli@quickbite.test', name: 'Napoli', role: Role.RESTAURANT },
  { email: 'greenbowl@quickbite.test', name: 'Green Bowl', role: Role.RESTAURANT },
  { email: 'burgerlab@quickbite.test', name: 'Burger Lab', role: Role.RESTAURANT },
  { email: 'sakura@quickbite.test', name: 'Sakura', role: Role.RESTAURANT },
  { email: 'sweetcorner@quickbite.test', name: 'Sweet Corner', role: Role.RESTAURANT },
  { email: 'phohanoi@quickbite.test', name: 'Pho Hanoi', role: Role.RESTAURANT },
  { email: 'trattoria@quickbite.test', name: 'Trattoria', role: Role.RESTAURANT },
  { email: 'tacoloco@quickbite.test', name: 'Taco Loco', role: Role.RESTAURANT },
  { email: 'maksym@quickbite.test', name: 'Максим', role: Role.COURIER },
  { email: 'ihor@quickbite.test', name: 'Ігор', role: Role.COURIER },
  { email: 'andrii@quickbite.test', name: 'Андрій', role: Role.COURIER },
  { email: 'oksana@quickbite.test', name: 'Оксана', role: Role.COURIER },
  { email: 'taras@quickbite.test', name: 'Тарас', role: Role.COURIER },
];

export async function seed(prisma: PrismaClient, options: SeedOptions = {}): Promise<void> {
  const password = process.env.SEED_PASSWORD;
  if (!password) throw new Error('SEED_PASSWORD is not set');
  const passwordHash = await hash(password);

  const userIds = new Map<string, string>();
  for (const user of USERS) {
    const saved = await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role, passwordHash },
      create: { ...user, passwordHash },
    });
    userIds.set(saved.email, saved.id);
  }

  for (const [email, vehicle] of Object.entries(COURIER_VEHICLES)) {
    const userId = userIds.get(email)!;
    await prisma.courierProfile.upsert({ where: { userId }, update: { vehicle }, create: { userId, vehicle } });
  }

  await seedRestaurants(prisma, userIds, options);
  await seedPromoCodes(prisma);
}

const DAY_MS = 24 * 60 * 60 * 1000;

async function seedPromoCodes(prisma: PrismaClient): Promise<void> {
  const now = Date.now();
  const napoli = await prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
  const active = { validFrom: new Date(now - DAY_MS), validTo: new Date(now + 365 * DAY_MS) };
  const codes = [
    {
      code: 'PIZZA10',
      type: PromoType.PERCENT,
      value: 10,
      minOrderAmount: 20000,
      usageLimit: 100,
      restaurantId: napoli.id,
      ...active,
    },
    {
      code: 'WELCOME50',
      type: PromoType.FIXED,
      value: 5000,
      minOrderAmount: 30000,
      usageLimit: 1000,
      restaurantId: null,
      ...active,
    },
    {
      code: 'EXPIRED',
      type: PromoType.PERCENT,
      value: 20,
      minOrderAmount: 0,
      usageLimit: 100,
      restaurantId: null,
      validFrom: new Date(now - 60 * DAY_MS),
      validTo: new Date(now - 30 * DAY_MS),
    },
  ];
  for (const { code, ...data } of codes) {
    await prisma.promoCode.upsert({ where: { code }, update: data, create: { code, ...data } });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await seed(prisma);
    const history = await seedOrderHistory(prisma);
    const complaints = await seedComplaints(prisma);
    console.log(`Seeded ${USERS.length} users, restaurants, ${history} past orders and ${complaints} complaints`);
  } finally {
    await prisma.$disconnect();
  }
}
