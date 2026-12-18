import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `prisma generate` runs during Docker build, where Render runtime env vars
    // are not available. Migrations still use DATABASE_URL at container startup.
    url: process.env.DATABASE_URL ?? 'postgresql://user:password@localhost:5432/placeholder',
  },
});
