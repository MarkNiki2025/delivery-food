import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const NAPOLI_URL = '/uploads/restaurants/napoli-pizza.webp';

describe('restaurant photos', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let imagesDir: string;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    imagesDir = await mkdtemp(path.join(tmpdir(), 'quickbite-seed-images-'));
    await sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#d35400' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'secret-gps' } })
      .toFile(path.join(imagesDir, 'napoli-pizza.jpg'));
    await resetDb(ctx.prisma);
    await seed(ctx.prisma, { restaurantImagesDir: imagesDir });
  });

  afterEach(async () => {
    await rm(imagesDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('converts a seed photo to a resized webp without metadata', async () => {
    const napoli = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    expect(napoli.imageUrl).toBe(NAPOLI_URL);
    const file = path.join(process.env.UPLOADS_DIR!, 'restaurants', 'napoli-pizza.webp');
    expect((await stat(file)).size).toBeGreaterThan(0);
    const meta = await sharp(file).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 1200, height: 800 });
    expect(meta.exif).toBeUndefined();
  });

  it('leaves restaurants without a photo empty', async () => {
    const sakura = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'sakura' } });
    expect(sakura.imageUrl).toBeNull();
  });

  it('clears the photo when its file is gone', async () => {
    await rm(path.join(imagesDir, 'napoli-pizza.jpg'));
    await seed(ctx.prisma, { restaurantImagesDir: imagesDir });
    const napoli = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    expect(napoli.imageUrl).toBeNull();
  });

  it('serves the photo as webp', async () => {
    const res = await http().get(NAPOLI_URL).expect(200);
    expect(res.headers['content-type']).toBe('image/webp');
  });

  it('returns the photo in the catalog and on the restaurant page', async () => {
    const list = await http().get('/restaurants').expect(200);
    const card = list.body.items.find((item: { slug: string }) => item.slug === 'napoli-pizza');
    expect(card.imageUrl).toBe(NAPOLI_URL);
    const details = await http().get('/restaurants/napoli-pizza').expect(200);
    expect(details.body.imageUrl).toBe(NAPOLI_URL);
  });
});
