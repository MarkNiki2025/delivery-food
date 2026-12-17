import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Cuisine, PrismaClient } from '../src/generated/prisma/client.js';
import { StorageService } from '../src/infra/storage/storage.service.js';

export type SeedOptions = { restaurantImagesDir?: string; menuImagesDir?: string };

const SEED_IMAGES_DIR = process.env.SEED_IMAGES_DIR ?? path.join(import.meta.dirname, '..', 'seed', 'images');
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const COVER_WIDTH = 1200;
const DISH_WIDTH = 800;

type SeedOption = { name: string; priceDelta: number };

type SeedGroup = { name: string; isRequired: boolean; minSelect: number; maxSelect: number; options: SeedOption[] };

type SeedItem = { name: string; description?: string; price: number; isAvailable?: boolean; groups?: SeedGroup[] };

type SeedCategory = { name: string; items: SeedItem[] };

type SeedRestaurant = {
  ownerEmail: string;
  slug: string;
  name: string;
  description: string;
  cuisine: Cuisine;
  addressText: string;
  lat: number;
  lng: number;
  deliveryRadiusM: number;
  deliveryBaseFee: number;
  deliveryPerKmFee: number;
  avgPrepMinutes: number;
  ratingAvg: number;
  ratingCount: number;
  hours: { opensAtMin: number; closesAtMin: number };
  menu: SeedCategory[];
};

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const REGULAR_HOURS = { opensAtMin: 300, closesAtMin: 1320 };

const pizzaSize: SeedGroup = {
  name: 'Розмір',
  isRequired: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: '30 см', priceDelta: 0 },
    { name: '40 см', priceDelta: 8000 },
  ],
};

const pizzaToppings: SeedGroup = {
  name: 'Додатки',
  isRequired: false,
  minSelect: 0,
  maxSelect: 3,
  options: [
    { name: 'Додатковий сир', priceDelta: 3000 },
    { name: 'Бекон', priceDelta: 4000 },
    { name: 'Халапеньо', priceDelta: 2500 },
    { name: 'Гриби', priceDelta: 2500 },
  ],
};

const RESTAURANTS: SeedRestaurant[] = [
  {
    ownerEmail: 'napoli@quickbite.test',
    slug: 'napoli-pizza',
    name: 'Napoli Pizza',
    description: 'Неаполітанська піца з дров’яної печі',
    cuisine: Cuisine.PIZZA,
    addressText: 'вул. Хрещатик, 15',
    lat: 50.4501,
    lng: 30.5234,
    deliveryRadiusM: 5000,
    deliveryBaseFee: 2900,
    deliveryPerKmFee: 800,
    avgPrepMinutes: 20,
    ratingAvg: 4.8,
    ratingCount: 320,
    hours: { opensAtMin: 600, closesAtMin: 1380 },
    menu: [
      {
        name: 'Піци',
        items: [
          { name: 'Маргарита', description: 'Томати, моцарела, базилік', price: 18900, groups: [pizzaSize, pizzaToppings] },
          { name: 'Пепероні', description: 'Гостра салямі, моцарела', price: 22900, groups: [pizzaSize] },
          { name: 'Чотири сири', description: 'Горгонзола, пармезан, моцарела', price: 24900, groups: [pizzaSize] },
          { name: 'Трюфельна', description: 'Трюфельний крем, печериці, моцарела', price: 32900, isAvailable: false },
        ],
      },
      {
        name: 'Закуски',
        items: [
          { name: 'Брускета з томатами', price: 9900 },
          { name: 'Часникові палички', price: 7900 },
        ],
      },
      {
        name: 'Напої',
        items: [
          { name: 'Cola 0.5', price: 4200 },
          { name: 'Лимонад', price: 5500 },
        ],
      },
      { name: 'Десерти', items: [{ name: 'Тірамісу', price: 11900 }] },
    ],
  },
  {
    ownerEmail: 'greenbowl@quickbite.test',
    slug: 'green-bowl',
    name: 'Green Bowl',
    description: 'Боули й салати',
    cuisine: Cuisine.HEALTHY,
    addressText: 'вул. Велика Васильківська, 5',
    lat: 50.442,
    lng: 30.513,
    deliveryRadiusM: 5000,
    deliveryBaseFee: 0,
    deliveryPerKmFee: 0,
    avgPrepMinutes: 15,
    ratingAvg: 4.6,
    ratingCount: 210,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Боули',
        items: [
          {
            name: 'Боул з лососем',
            price: 26900,
            groups: [
              {
                name: 'Основа',
                isRequired: true,
                minSelect: 1,
                maxSelect: 1,
                options: [
                  { name: 'Рис', priceDelta: 0 },
                  { name: 'Кіноа', priceDelta: 2000 },
                ],
              },
            ],
          },
          { name: 'Боул з куркою', price: 21900 },
          { name: 'Веганський боул', price: 19900 },
        ],
      },
      {
        name: 'Смузі',
        items: [
          { name: 'Зелений смузі', price: 8900 },
          { name: 'Ягідний смузі', price: 8900 },
          { name: 'Манго-маракуя', price: 9900 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'burgerlab@quickbite.test',
    slug: 'burger-lab',
    name: 'Burger Lab',
    description: 'Крафтові бургери',
    cuisine: Cuisine.BURGERS,
    addressText: 'вул. Ярославів Вал, 14',
    lat: 50.4547,
    lng: 30.503,
    deliveryRadiusM: 6000,
    deliveryBaseFee: 3900,
    deliveryPerKmFee: 700,
    avgPrepMinutes: 25,
    ratingAvg: 4.7,
    ratingCount: 280,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Бургери',
        items: [
          {
            name: 'Класичний',
            price: 22900,
            groups: [
              {
                name: 'Прожарка',
                isRequired: true,
                minSelect: 1,
                maxSelect: 1,
                options: [
                  { name: 'Medium', priceDelta: 0 },
                  { name: 'Well done', priceDelta: 0 },
                ],
              },
            ],
          },
          { name: 'Чізбургер', price: 24900 },
          { name: 'Чилі бургер', price: 25900 },
        ],
      },
      {
        name: 'Гарніри',
        items: [
          { name: 'Картопля фрі', price: 7900 },
          { name: 'Батат фрі', price: 9900 },
          { name: 'Цибулеві кільця', price: 8900 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'sakura@quickbite.test',
    slug: 'sakura',
    name: 'Sakura',
    description: 'Суші й роли до пізньої ночі',
    cuisine: Cuisine.SUSHI,
    addressText: 'вул. Басейна, 2',
    lat: 50.438,
    lng: 30.52,
    deliveryRadiusM: 7000,
    deliveryBaseFee: 4900,
    deliveryPerKmFee: 900,
    avgPrepMinutes: 25,
    ratingAvg: 4.9,
    ratingCount: 410,
    hours: { opensAtMin: 300, closesAtMin: 1560 },
    menu: [
      {
        name: 'Роли',
        items: [
          { name: 'Філадельфія', price: 38900 },
          { name: 'Каліфорнія', price: 32900 },
          { name: 'Дракон', price: 41900 },
        ],
      },
      {
        name: 'Супи',
        items: [
          { name: 'Місо', price: 9900 },
          { name: 'Том ям', price: 17900 },
          { name: 'Рамен', price: 21900 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'sweetcorner@quickbite.test',
    slug: 'sweet-corner',
    name: 'Sweet Corner',
    description: 'Десерти й кава',
    cuisine: Cuisine.DESSERTS,
    addressText: 'вул. Михайлівська, 20',
    lat: 50.458,
    lng: 30.517,
    deliveryRadiusM: 4000,
    deliveryBaseFee: 1900,
    deliveryPerKmFee: 600,
    avgPrepMinutes: 10,
    ratingAvg: 4.5,
    ratingCount: 150,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Торти',
        items: [
          { name: 'Наполеон', price: 12900 },
          { name: 'Медовик', price: 11900 },
          { name: 'Чізкейк', price: 13900 },
        ],
      },
      {
        name: 'Кава',
        items: [
          { name: 'Капучино', price: 6500 },
          { name: 'Лате', price: 6900 },
          { name: 'Флет вайт', price: 7500 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'phohanoi@quickbite.test',
    slug: 'pho-hanoi',
    name: 'Pho Hanoi',
    description: "В'єтнамська кухня",
    cuisine: Cuisine.ASIAN,
    addressText: 'вул. Саксаганського, 70',
    lat: 50.441,
    lng: 30.489,
    deliveryRadiusM: 6000,
    deliveryBaseFee: 3500,
    deliveryPerKmFee: 800,
    avgPrepMinutes: 20,
    ratingAvg: 4.7,
    ratingCount: 190,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Фо',
        items: [
          { name: 'Фо бо', price: 23900 },
          { name: 'Фо га', price: 21900 },
          { name: 'Фо чай', price: 19900 },
        ],
      },
      {
        name: 'Закуски',
        items: [
          { name: 'Нем', price: 12900 },
          { name: 'Спринг роли', price: 11900 },
          { name: 'Бань мі', price: 15900 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'trattoria@quickbite.test',
    slug: 'trattoria',
    name: 'Trattoria',
    description: 'Паста й класика Італії',
    cuisine: Cuisine.ITALIAN,
    addressText: 'вул. Лютеранська, 3',
    lat: 50.427,
    lng: 30.539,
    deliveryRadiusM: 6000,
    deliveryBaseFee: 4500,
    deliveryPerKmFee: 800,
    avgPrepMinutes: 25,
    ratingAvg: 4.6,
    ratingCount: 170,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Паста',
        items: [
          { name: 'Карбонара', price: 24900 },
          { name: 'Болоньєзе', price: 22900 },
          { name: 'Песто', price: 21900 },
        ],
      },
      {
        name: 'Салати',
        items: [
          { name: 'Цезар', price: 18900 },
          { name: 'Капрезе', price: 17900 },
          { name: 'Панцанела', price: 16900 },
        ],
      },
    ],
  },
  {
    ownerEmail: 'tacoloco@quickbite.test',
    slug: 'taco-loco',
    name: 'Taco Loco',
    description: 'Тако й буріто на Оболоні',
    cuisine: Cuisine.MEXICAN,
    addressText: 'просп. Оболонський, 21',
    lat: 50.501,
    lng: 30.498,
    deliveryRadiusM: 2000,
    deliveryBaseFee: 2900,
    deliveryPerKmFee: 700,
    avgPrepMinutes: 15,
    ratingAvg: 4.4,
    ratingCount: 120,
    hours: REGULAR_HOURS,
    menu: [
      {
        name: 'Тако',
        items: [
          { name: 'Тако з яловичиною', price: 14900 },
          { name: 'Тако з куркою', price: 13900 },
          { name: 'Тако з грибами', price: 12900 },
        ],
      },
      {
        name: 'Буріто',
        items: [
          { name: 'Буріто класичне', price: 19900 },
          { name: 'Буріто гостре', price: 20900 },
          { name: 'Кесадилья', price: 17900 },
        ],
      },
    ],
  },
];

export async function seedRestaurants(
  prisma: PrismaClient,
  ownerIds: Map<string, string>,
  options: SeedOptions = {},
): Promise<void> {
  const storage = new StorageService(process.env.UPLOADS_DIR ?? 'uploads');
  const covers = await convertCovers(storage, options.restaurantImagesDir ?? path.join(SEED_IMAGES_DIR, 'restaurants'));
  for (const { ownerEmail, hours, menu, ...data } of RESTAURANTS) {
    const ownerId = ownerIds.get(ownerEmail);
    if (!ownerId) throw new Error(`Seed owner ${ownerEmail} is missing`);

    const imageUrl = covers.get(data.slug) ?? null;
    const restaurant = await prisma.restaurant.upsert({
      where: { slug: data.slug },
      update: { ...data, ownerId, imageUrl },
      create: { ...data, ownerId, imageUrl },
    });

    await prisma.$transaction([
      prisma.openingHours.deleteMany({ where: { restaurantId: restaurant.id } }),
      prisma.openingHours.createMany({
        data: WEEKDAYS.map((weekday) => ({ restaurantId: restaurant.id, weekday, ...hours })),
      }),
    ]);

    const hasMenu = await prisma.menuCategory.count({ where: { restaurantId: restaurant.id } });
    if (hasMenu > 0) continue;

    for (const [categoryIndex, category] of menu.entries()) {
      await prisma.menuCategory.create({
        data: {
          restaurantId: restaurant.id,
          name: category.name,
          sortOrder: categoryIndex,
          items: {
            create: category.items.map((item, itemIndex) => ({
              restaurantId: restaurant.id,
              name: item.name,
              description: item.description,
              price: item.price,
              isAvailable: item.isAvailable ?? true,
              sortOrder: itemIndex,
              optionGroups: {
                create: (item.groups ?? []).map((group, groupIndex) => ({
                  name: group.name,
                  isRequired: group.isRequired,
                  minSelect: group.minSelect,
                  maxSelect: group.maxSelect,
                  sortOrder: groupIndex,
                  options: {
                    create: group.options.map((option, optionIndex) => ({ ...option, sortOrder: optionIndex })),
                  },
                })),
              },
            })),
          },
        },
      });
    }
  }
  await seedMenuPhotos(prisma, storage, options.menuImagesDir ?? path.join(SEED_IMAGES_DIR, 'menu'));
}

async function imageFiles(dir: string): Promise<{ file: string; name: string }[]> {
  const files = await readdir(dir).catch(() => [] as string[]);
  return files
    .map((file) => ({ file: path.join(dir, file), ...path.parse(file) }))
    .filter(({ ext }) => IMAGE_EXTENSIONS.includes(ext.toLowerCase()))
    .map(({ file, name }) => ({ file, name: name.normalize('NFC') }));
}

async function convertCovers(storage: StorageService, sourceDir: string): Promise<Map<string, string>> {
  const covers = new Map<string, string>();
  for (const { file, name: slug } of await imageFiles(sourceDir)) {
    covers.set(slug, await storage.saveImage(file, 'restaurants', { width: COVER_WIDTH, name: slug }));
  }
  return covers;
}

async function seedMenuPhotos(prisma: PrismaClient, storage: StorageService, sourceDir: string): Promise<void> {
  for (const { slug } of RESTAURANTS) {
    for (const { file, name } of await imageFiles(path.join(sourceDir, slug))) {
      const item = await prisma.menuItem.findFirst({ where: { name, restaurant: { slug } } });
      if (!item) throw new Error(`Seed photo ${slug}/${name} matches no dish`);
      const imageUrl = await storage.saveImage(file, 'menu', { width: DISH_WIDTH, name: stableId(`${slug}/${name}`) });
      if (item.imageUrl !== imageUrl) {
        await prisma.menuItem.update({ where: { id: item.id }, data: { imageUrl } });
        await storage.remove(item.imageUrl);
      }
    }
  }
}

function stableId(key: string): string {
  const hex = createHash('sha256').update(key).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-');
}
