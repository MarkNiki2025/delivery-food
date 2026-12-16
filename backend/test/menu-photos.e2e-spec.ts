import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const MENU_URL = /^\/uploads\/menu\/[0-9a-f-]{36}\.webp$/;

describe('menu photos', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let margheritaId: string;
  let png: Buffer;
  const tokens = new Map<string, string>();
  const http = () => request(ctx.app.getHttpServer());
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  const uploadedFile = (url: string) => path.resolve(process.env.UPLOADS_DIR!, url.replace('/uploads/', ''));
  const putPhoto = (name: string, file: Buffer, filename = 'photo.png', itemId = margheritaId) =>
    http().put(`/cabinet/menu/items/${itemId}/photo`).set(as(name)).attach('file', file, filename);

  beforeAll(async () => {
    ctx = await createTestApp();
    png = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#e67e22' } })
      .png()
      .toBuffer();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const name of ['napoli', 'sakura', 'olena']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
    margheritaId = (await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Маргарита' } })).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('stores an uploaded photo as a resized webp and links it to the dish', async () => {
    const res = await putPhoto('napoli', png).expect(200);
    expect(res.body.imageUrl).toMatch(MENU_URL);
    const meta = await sharp(uploadedFile(res.body.imageUrl)).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 800, height: 600 });
    const served = await http().get(res.body.imageUrl).expect(200);
    expect(served.headers['content-type']).toBe('image/webp');
    const details = await http().get('/restaurants/napoli-pizza').expect(200);
    const items = details.body.categories.flatMap((category: { items: { id: string; imageUrl: string }[] }) => category.items);
    expect(items.find((item: { id: string }) => item.id === margheritaId).imageUrl).toBe(res.body.imageUrl);
  });

  it('deletes the previous file when the photo is replaced', async () => {
    const first = await putPhoto('napoli', png).expect(200);
    const second = await putPhoto('napoli', png).expect(200);
    expect(second.body.imageUrl).not.toBe(first.body.imageUrl);
    await expect(stat(uploadedFile(first.body.imageUrl))).rejects.toThrow();
    expect((await stat(uploadedFile(second.body.imageUrl))).size).toBeGreaterThan(0);
  });

  it('removes the photo', async () => {
    const uploaded = await putPhoto('napoli', png).expect(200);
    const res = await http().delete(`/cabinet/menu/items/${margheritaId}/photo`).set(as('napoli')).expect(200);
    expect(res.body.imageUrl).toBeNull();
    await expect(stat(uploadedFile(uploaded.body.imageUrl))).rejects.toThrow();
  });

  it('checks the file content, not its name', async () => {
    const res = await putPhoto('napoli', Buffer.from('definitely not an image'), 'fake.png').expect(422);
    expect(res.body.code).toBe('INVALID_FILE');
  });

  it('requires a file', async () => {
    const res = await http().put(`/cabinet/menu/items/${margheritaId}/photo`).set(as('napoli')).expect(422);
    expect(res.body.code).toBe('INVALID_FILE');
  });

  it('rejects files above 5 MB', async () => {
    const res = await putPhoto('napoli', Buffer.alloc(6 * 1024 * 1024, 1), 'big.png').expect(413);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
  });

  it('does not store anything for a dish of another restaurant', async () => {
    const before = await readdir(path.resolve(process.env.UPLOADS_DIR!, 'menu')).catch(() => []);
    await putPhoto('sakura', png).expect(404);
    const after = await readdir(path.resolve(process.env.UPLOADS_DIR!, 'menu')).catch(() => []);
    expect(after).toHaveLength(before.length);
    const margherita = await ctx.prisma.menuItem.findUniqueOrThrow({ where: { id: margheritaId } });
    expect(margherita.imageUrl).toBeNull();
  });

  it('is only for restaurant owners', async () => {
    await putPhoto('olena', png).expect(403);
  });

  it('no longer accepts imageUrl in the dish update', async () => {
    await http()
      .patch(`/cabinet/menu/items/${margheritaId}`)
      .set(as('napoli'))
      .send({ imageUrl: '/uploads/menu/00000000-0000-0000-0000-000000000000.webp' })
      .expect(400);
  });

  it('seeds dish photos from the images folder', async () => {
    const imagesDir = await mkdtemp(path.join(tmpdir(), 'quickbite-menu-images-'));
    try {
      await mkdir(path.join(imagesDir, 'napoli-pizza'));
      await sharp(png).jpeg().toFile(path.join(imagesDir, 'napoli-pizza', 'Маргарита.jpg'));
      await seed(ctx.prisma, { menuImagesDir: imagesDir });
      const margherita = await ctx.prisma.menuItem.findUniqueOrThrow({ where: { id: margheritaId } });
      expect(margherita.imageUrl).toMatch(MENU_URL);
      expect((await sharp(uploadedFile(margherita.imageUrl!)).metadata()).width).toBe(800);
    } finally {
      await rm(imagesDir, { recursive: true, force: true });
    }
  });
});
