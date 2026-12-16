import { HttpStatus, Injectable } from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';
import { CabinetRestaurantService } from '@/api/cabinet-restaurant/cabinet-restaurant.service.js';
import type { MenuItemView } from '@/api/restaurants/restaurants.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { StorageService } from '@/infra/storage/storage.service.js';
import { CategoryDto } from './dto/category.dto.js';
import { CreateMenuItemDto, UpdateMenuItemDto } from './dto/menu-item.dto.js';
import { OptionGroupDto, ReplaceOptionGroupsDto } from './dto/option-groups.dto.js';

type CategoryView = { id: string; name: string; sortOrder: number };

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_WIDTH = 800;

const ITEM_WITH_OPTIONS = {
  optionGroups: { orderBy: { sortOrder: 'asc' }, include: { options: { orderBy: { sortOrder: 'asc' } } } },
} satisfies Prisma.MenuItemInclude;

type ItemWithOptions = Prisma.MenuItemGetPayload<{ include: typeof ITEM_WITH_OPTIONS }>;

@Injectable()
export class CabinetMenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cabinet: CabinetRestaurantService,
    private readonly storage: StorageService,
  ) {}

  async createCategory(userId: string, dto: CategoryDto): Promise<CategoryView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const last = await this.prisma.menuCategory.aggregate({ where: { restaurantId }, _max: { sortOrder: true } });
    return this.prisma.menuCategory.create({
      data: { restaurantId, name: dto.name, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select: { id: true, name: true, sortOrder: true },
    });
  }

  async renameCategory(userId: string, categoryId: string, dto: CategoryDto): Promise<CategoryView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const { count } = await this.prisma.menuCategory.updateMany({
      where: { id: categoryId, restaurantId },
      data: { name: dto.name },
    });
    if (count === 0) throw notFound();
    return this.prisma.menuCategory.findUniqueOrThrow({
      where: { id: categoryId },
      select: { id: true, name: true, sortOrder: true },
    });
  }

  async deleteCategory(userId: string, categoryId: string): Promise<void> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const items = await this.prisma.menuItem.findMany({
      where: { categoryId, restaurantId },
      select: { imageUrl: true },
    });
    const { count } = await this.prisma.menuCategory.deleteMany({ where: { id: categoryId, restaurantId } });
    if (count === 0) throw notFound();
    await Promise.all(items.map((item) => this.storage.remove(item.imageUrl)));
  }

  async reorderCategories(userId: string, ids: string[]): Promise<void> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const current = await this.prisma.menuCategory.findMany({ where: { restaurantId }, select: { id: true } });
    assertSameIds(current, ids);
    await this.prisma.$transaction(
      ids.map((id, sortOrder) => this.prisma.menuCategory.update({ where: { id }, data: { sortOrder } })),
    );
  }

  async createItem(userId: string, dto: CreateMenuItemDto): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    await this.ownCategory(restaurantId, dto.categoryId);
    const item = await this.prisma.menuItem.create({
      data: {
        restaurantId,
        categoryId: dto.categoryId,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        sortOrder: await this.nextItemSortOrder(dto.categoryId),
      },
      include: ITEM_WITH_OPTIONS,
    });
    return toItemView(item);
  }

  async updateItem(userId: string, itemId: string, dto: UpdateMenuItemDto): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const item = await this.ownItem(restaurantId, itemId);
    const movesCategory = dto.categoryId !== undefined && dto.categoryId !== item.categoryId;
    if (movesCategory) await this.ownCategory(restaurantId, dto.categoryId!);
    const updated = await this.prisma.menuItem.update({
      where: { id: itemId },
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        ...(movesCategory ? { sortOrder: await this.nextItemSortOrder(dto.categoryId!) } : {}),
      },
      include: ITEM_WITH_OPTIONS,
    });
    return toItemView(updated);
  }

  async deleteItem(userId: string, itemId: string): Promise<void> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const item = await this.ownItem(restaurantId, itemId);
    await this.prisma.menuItem.delete({ where: { id: item.id } });
    await this.storage.remove(item.imageUrl);
  }

  async setPhoto(userId: string, itemId: string, file: Buffer | undefined): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const item = await this.ownItem(restaurantId, itemId);
    const type = file && (await fileTypeFromBuffer(file));
    if (!file || !type || !PHOTO_TYPES.includes(type.mime)) throw invalidFile();
    const imageUrl = await this.storage.saveImage(file, 'menu', { width: PHOTO_WIDTH }).catch(() => {
      throw invalidFile();
    });
    return this.replaceImage(item, imageUrl);
  }

  async removePhoto(userId: string, itemId: string): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    return this.replaceImage(await this.ownItem(restaurantId, itemId), null);
  }

  private async replaceImage(item: { id: string; imageUrl: string | null }, imageUrl: string | null): Promise<MenuItemView> {
    const updated = await this.prisma.menuItem.update({
      where: { id: item.id },
      data: { imageUrl },
      include: ITEM_WITH_OPTIONS,
    });
    await this.storage.remove(item.imageUrl);
    return toItemView(updated);
  }

  async setAvailability(userId: string, itemId: string, isAvailable: boolean): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    const { count } = await this.prisma.menuItem.updateMany({
      where: { id: itemId, restaurantId },
      data: { isAvailable },
    });
    if (count === 0) throw notFound();
    return toItemView(await this.prisma.menuItem.findUniqueOrThrow({ where: { id: itemId }, include: ITEM_WITH_OPTIONS }));
  }

  async reorderItems(userId: string, categoryId: string, ids: string[]): Promise<void> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    await this.ownCategory(restaurantId, categoryId);
    const current = await this.prisma.menuItem.findMany({ where: { categoryId }, select: { id: true } });
    assertSameIds(current, ids);
    await this.prisma.$transaction(
      ids.map((id, sortOrder) => this.prisma.menuItem.update({ where: { id }, data: { sortOrder } })),
    );
  }

  async replaceOptionGroups(userId: string, itemId: string, dto: ReplaceOptionGroupsDto): Promise<MenuItemView> {
    const { id: restaurantId } = await this.cabinet.ownRestaurant(userId);
    await this.ownItem(restaurantId, itemId);
    dto.groups.forEach(assertSelectRange);
    const item = await this.prisma.$transaction(async (tx) => {
      await tx.optionGroup.deleteMany({ where: { itemId } });
      for (const [groupIndex, group] of dto.groups.entries()) {
        await tx.optionGroup.create({
          data: {
            itemId,
            name: group.name,
            isRequired: group.isRequired,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            sortOrder: groupIndex,
            options: {
              create: group.options.map((option, optionIndex) => ({
                name: option.name,
                priceDelta: option.priceDelta,
                sortOrder: optionIndex,
              })),
            },
          },
        });
      }
      return tx.menuItem.findUniqueOrThrow({ where: { id: itemId }, include: ITEM_WITH_OPTIONS });
    });
    return toItemView(item);
  }

  private async ownCategory(restaurantId: string, categoryId: string): Promise<void> {
    const category = await this.prisma.menuCategory.findFirst({
      where: { id: categoryId, restaurantId },
      select: { id: true },
    });
    if (!category) throw notFound();
  }

  private async ownItem(
    restaurantId: string,
    itemId: string,
  ): Promise<{ id: string; categoryId: string; imageUrl: string | null }> {
    const item = await this.prisma.menuItem.findFirst({
      where: { id: itemId, restaurantId },
      select: { id: true, categoryId: true, imageUrl: true },
    });
    if (!item) throw notFound();
    return item;
  }

  private async nextItemSortOrder(categoryId: string): Promise<number> {
    const last = await this.prisma.menuItem.aggregate({ where: { categoryId }, _max: { sortOrder: true } });
    return (last._max.sortOrder ?? -1) + 1;
  }
}

function notFound(): AppException {
  return new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
}

function invalidFile(): AppException {
  return new AppException('INVALID_FILE', HttpStatus.UNPROCESSABLE_ENTITY, { allowed: PHOTO_TYPES });
}

function assertSameIds(current: { id: string }[], ids: string[]): void {
  const expected = new Set(current.map((row) => row.id));
  if (ids.length !== expected.size || ids.some((id) => !expected.has(id))) {
    throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
      ids: ['ids must contain exactly the current items, each once'],
    });
  }
}

function assertSelectRange(group: OptionGroupDto, index: number): void {
  const problems: string[] = [];
  if (group.isRequired && group.minSelect < 1) problems.push('required group needs minSelect of at least 1');
  if (group.maxSelect < group.minSelect) problems.push('maxSelect must not be below minSelect');
  if (group.maxSelect > group.options.length) problems.push('maxSelect must not exceed the number of options');
  if (problems.length > 0) {
    throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, { [`groups.${index}`]: problems });
  }
}

function toItemView(item: ItemWithOptions): MenuItemView {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    imageUrl: item.imageUrl,
    isAvailable: item.isAvailable,
    optionGroups: item.optionGroups.map((group) => ({
      id: group.id,
      name: group.name,
      isRequired: group.isRequired,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      options: group.options.map((option) => ({ id: option.id, name: option.name, priceDelta: option.priceDelta })),
    })),
  };
}
