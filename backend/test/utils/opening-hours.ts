import type { PrismaService } from '@/infra/prisma/prisma.service.js';

const REGULAR = { opensAtMin: 300, closesAtMin: 1320 };

const BY_SLUG: Record<string, { opensAtMin: number; closesAtMin: number }> = {
  'napoli-pizza': { opensAtMin: 600, closesAtMin: 1380 },
  sakura: { opensAtMin: 300, closesAtMin: 1560 },
};

export async function useRealisticHours(prisma: PrismaService): Promise<void> {
  await prisma.openingHours.updateMany({ data: REGULAR });
  for (const [slug, hours] of Object.entries(BY_SLUG)) {
    await prisma.openingHours.updateMany({ where: { restaurant: { slug } }, data: hours });
  }
}
