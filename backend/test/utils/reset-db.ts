import { PrismaService } from '@/infra/prisma/prisma.service.js';

const KEEP_TABLES = ['_prisma_migrations', 'spatial_ref_sys'];

export async function resetDb(prisma: PrismaService): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  `;
  const tables = rows
    .map((row) => row.tablename)
    .filter((name) => !KEEP_TABLES.includes(name))
    .map((name) => `"public"."${name}"`);
  if (tables.length === 0) return;
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.join(', ')} CASCADE`);
}
