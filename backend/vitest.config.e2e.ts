import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

const env = config({ path: '.env.test', override: true, quiet: true }).parsed ?? {};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    env,
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    hookTimeout: 30_000,
  },
});
