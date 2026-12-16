import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

type MenuItem = { id: string; name: string; isAvailable: boolean; imageUrl: string | null; optionGroups: OptionGroup[] };
type OptionGroup = { name: string; isRequired: boolean; minSelect: number; maxSelect: number; options: { name: string }[] };
type Category = { id: string; name: string; items: MenuItem[] };

describe('restaurant cabinet', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();

  async function tokenOf(login: string): Promise<string> {
    const email = `${login}@quickbite.test`;
    const res = await http().post('/auth/login').send({ email, password: process.env.SEED_PASSWORD }).expect(200);
    return res.body.accessToken as string;
  }

  const as = (login: string) => ({ Authorization: `Bearer ${tokens.get(login)}` });

  async function publicMenu(slug = 'napoli-pizza'): Promise<Category[]> {
    const res = await http().get(`/restaurants/${slug}`).expect(200);
    return res.body.categories as Category[];
  }

  async function itemId(name: string): Promise<string> {
    const item = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name } });
    return item.id;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const login of ['napoli', 'sakura', 'olena']) tokens.set(login, await tokenOf(login));
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('access', () => {
    it('returns the owner restaurant with its menu', async () => {
      const res = await http().get('/cabinet/restaurant').set(as('napoli')).expect(200);
      expect(res.body.slug).toBe('napoli-pizza');
      expect(res.body.categories).toHaveLength(4);
    });

    it('forbids clients and rejects anonymous users', async () => {
      const forbidden = await http().get('/cabinet/restaurant').set(as('olena')).expect(403);
      expect(forbidden.body.code).toBe('FORBIDDEN');
      await http().get('/cabinet/restaurant').expect(401);
    });

    it('hides another restaurant items behind 404', async () => {
      const margherita = await itemId('Маргарита');
      const res = await http()
        .patch(`/cabinet/menu/items/${margherita}`)
        .set(as('sakura'))
        .send({ price: 1 })
        .expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
      await http().delete(`/cabinet/menu/items/${margherita}`).set(as('sakura')).expect(404);
      const unchanged = await ctx.prisma.menuItem.findUniqueOrThrow({ where: { id: margherita } });
      expect(unchanged.price).toBe(18900);
    });

    it('rejects a malformed id with 400', async () => {
      await http().patch('/cabinet/menu/items/not-a-uuid').set(as('napoli')).send({ price: 100 }).expect(400);
    });
  });

  describe('profile and hours', () => {
    it('stops accepting orders and shows it publicly', async () => {
      await http().patch('/cabinet/restaurant').set(as('napoli')).send({ isAcceptingOrders: false }).expect(200);
      const res = await http().get('/restaurants/napoli-pizza').expect(200);
      expect(res.body.isAcceptingOrders).toBe(false);
    });

    it('validates profile limits and refuses unknown fields', async () => {
      await http().patch('/cabinet/restaurant').set(as('napoli')).send({ avgPrepMinutes: 0 }).expect(400);
      await http().patch('/cabinet/restaurant').set(as('napoli')).send({ slug: 'hacked' }).expect(400);
    });

    it('replaces the whole week of hours', async () => {
      const hours = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAtMin: 540, closesAtMin: 1260 }));
      await http().put('/cabinet/hours').set(as('napoli')).send({ hours }).expect(200);
      const res = await http().get('/restaurants/napoli-pizza').expect(200);
      expect(res.body.openingHours).toEqual(hours);
    });

    it('rejects overlapping hours, including across midnight', async () => {
      const sameDay = [
        { weekday: 3, opensAtMin: 600, closesAtMin: 900 },
        { weekday: 3, opensAtMin: 840, closesAtMin: 1200 },
      ];
      const res = await http().put('/cabinet/hours').set(as('napoli')).send({ hours: sameDay }).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      const acrossMidnight = [
        { weekday: 7, opensAtMin: 1200, closesAtMin: 1560 },
        { weekday: 1, opensAtMin: 0, closesAtMin: 60 },
      ];
      await http().put('/cabinet/hours').set(as('napoli')).send({ hours: acrossMidnight }).expect(400);
      await http()
        .put('/cabinet/hours')
        .set(as('napoli'))
        .send({ hours: [{ weekday: 1, opensAtMin: 600, closesAtMin: 600 }] })
        .expect(400);
    });
  });

  describe('stop-list and items', () => {
    it('puts an item on the stop-list and back', async () => {
      const margherita = await itemId('Маргарита');
      await http()
        .patch(`/cabinet/menu/items/${margherita}/availability`)
        .set(as('napoli'))
        .send({ isAvailable: false })
        .expect(200);
      let pizzas = (await publicMenu())[0].items;
      expect(pizzas.find((item) => item.name === 'Маргарита')?.isAvailable).toBe(false);
      await http()
        .patch(`/cabinet/menu/items/${margherita}/availability`)
        .set(as('napoli'))
        .send({ isAvailable: true })
        .expect(200);
      pizzas = (await publicMenu())[0].items;
      expect(pizzas.find((item) => item.name === 'Маргарита')?.isAvailable).toBe(true);
    });

    it('creates a category with an item at the end of the menu', async () => {
      const category = await http().post('/cabinet/menu/categories').set(as('napoli')).send({ name: 'Салати' }).expect(201);
      await http()
        .post('/cabinet/menu/items')
        .set(as('napoli'))
        .send({ categoryId: category.body.id, name: 'Цезар', price: 15900 })
        .expect(201);
      const menu = await publicMenu();
      expect(menu.map((c) => c.name)).toEqual(['Піци', 'Закуски', 'Напої', 'Десерти', 'Салати']);
      expect(menu[4].items.map((item) => item.name)).toEqual(['Цезар']);
    });

    it('rejects invalid prices, foreign categories and external image urls', async () => {
      const pizzas = (await publicMenu())[0];
      await http()
        .post('/cabinet/menu/items')
        .set(as('napoli'))
        .send({ categoryId: pizzas.id, name: 'Безкоштовна', price: 0 })
        .expect(400);
      await http()
        .post('/cabinet/menu/items')
        .set(as('sakura'))
        .send({ categoryId: pizzas.id, name: 'Чужа', price: 1000 })
        .expect(404);
      const margherita = await itemId('Маргарита');
      await http()
        .patch(`/cabinet/menu/items/${margherita}`)
        .set(as('napoli'))
        .send({ imageUrl: 'https://evil.example/x.png' })
        .expect(400);
    });

    it('deletes a category together with its items', async () => {
      const drinks = (await publicMenu())[2];
      await http().delete(`/cabinet/menu/categories/${drinks.id}`).set(as('napoli')).expect(204);
      expect(await ctx.prisma.menuItem.count({ where: { categoryId: drinks.id } })).toBe(0);
      expect((await publicMenu()).map((c) => c.name)).toEqual(['Піци', 'Закуски', 'Десерти']);
    });
  });

  describe('ordering', () => {
    it('reorders categories only with the exact set of ids', async () => {
      const ids = (await publicMenu()).map((category) => category.id);
      await http()
        .put('/cabinet/menu/categories/order')
        .set(as('napoli'))
        .send({ ids: ids.slice(1) })
        .expect(400);
      const sakuraCategory = (await publicMenu('sakura'))[0].id;
      await http()
        .put('/cabinet/menu/categories/order')
        .set(as('napoli'))
        .send({ ids: [...ids.slice(1), sakuraCategory] })
        .expect(400);
      await http()
        .put('/cabinet/menu/categories/order')
        .set(as('napoli'))
        .send({ ids: [...ids].reverse() })
        .expect(200);
      expect((await publicMenu()).map((category) => category.id)).toEqual([...ids].reverse());
    });

    it('reorders items inside a category', async () => {
      const pizzas = (await publicMenu())[0];
      const reversed = pizzas.items.map((item) => item.id).reverse();
      await http()
        .put(`/cabinet/menu/categories/${pizzas.id}/items/order`)
        .set(as('napoli'))
        .send({ ids: reversed })
        .expect(200);
      expect((await publicMenu())[0].items.map((item) => item.id)).toEqual(reversed);
    });
  });

  describe('option groups', () => {
    const size = {
      name: 'Розмір',
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
      options: [
        { name: '25 см', priceDelta: 0 },
        { name: '35 см', priceDelta: 6000 },
      ],
    };

    it('replaces all option groups of an item', async () => {
      const margherita = await itemId('Маргарита');
      await http()
        .put(`/cabinet/menu/items/${margherita}/option-groups`)
        .set(as('napoli'))
        .send({ groups: [size] })
        .expect(200);
      const item = (await publicMenu())[0].items.find((row) => row.name === 'Маргарита')!;
      expect(item.optionGroups).toHaveLength(1);
      expect(item.optionGroups[0].options.map((option) => option.name)).toEqual(['25 см', '35 см']);
    });

    it.each([
      ['required group with min 0', { ...size, minSelect: 0 }],
      ['max below min', { ...size, isRequired: false, minSelect: 2, maxSelect: 1 }],
      ['max above option count', { ...size, maxSelect: 3 }],
      ['negative price delta', { ...size, options: [{ name: 'Мінус', priceDelta: -100 }] }],
    ])('rejects %s', async (_label, group) => {
      const margherita = await itemId('Маргарита');
      const res = await http()
        .put(`/cabinet/menu/items/${margherita}/option-groups`)
        .set(as('napoli'))
        .send({ groups: [group] })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(await ctx.prisma.optionGroup.count({ where: { itemId: margherita } })).toBe(2);
    });
  });
});
