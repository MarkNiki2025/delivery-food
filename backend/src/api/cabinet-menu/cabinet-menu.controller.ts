import { Body, Controller, Delete, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { MenuItemView } from '@/api/restaurants/restaurants.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { AvailabilityDto } from './dto/availability.dto.js';
import { CategoryDto } from './dto/category.dto.js';
import { CreateMenuItemDto, UpdateMenuItemDto } from './dto/menu-item.dto.js';
import { ReplaceOptionGroupsDto } from './dto/option-groups.dto.js';
import { ReorderDto } from './dto/reorder.dto.js';
import { CabinetMenuService } from './cabinet-menu.service.js';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

@ApiTags('cabinet-menu')
@ApiBearerAuth()
@Roles('RESTAURANT')
@Controller('cabinet/menu')
export class CabinetMenuController {
  constructor(private readonly menu: CabinetMenuService) {}

  @Post('categories')
  createCategory(@CurrentUser() user: AuthUser, @Body() dto: CategoryDto) {
    return this.menu.createCategory(user.id, dto);
  }

  @Put('categories/order')
  reorderCategories(@CurrentUser() user: AuthUser, @Body() dto: ReorderDto): Promise<void> {
    return this.menu.reorderCategories(user.id, dto.ids);
  }

  @Patch('categories/:id')
  renameCategory(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CategoryDto,
  ) {
    return this.menu.renameCategory(user.id, id, dto);
  }

  @Delete('categories/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCategory(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.menu.deleteCategory(user.id, id);
  }

  @Put('categories/:id/items/order')
  reorderItems(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderDto,
  ): Promise<void> {
    return this.menu.reorderItems(user.id, id, dto.ids);
  }

  @Post('items')
  createItem(@CurrentUser() user: AuthUser, @Body() dto: CreateMenuItemDto): Promise<MenuItemView> {
    return this.menu.createItem(user.id, dto);
  }

  @Patch('items/:id')
  updateItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuItemDto,
  ): Promise<MenuItemView> {
    return this.menu.updateItem(user.id, id, dto);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteItem(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.menu.deleteItem(user.id, id);
  }

  @Patch('items/:id/availability')
  setAvailability(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AvailabilityDto,
  ): Promise<MenuItemView> {
    return this.menu.setAvailability(user.id, id, dto.isAvailable);
  }

  @Put('items/:id/photo')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  setPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<MenuItemView> {
    return this.menu.setPhoto(user.id, id, file?.buffer);
  }

  @Delete('items/:id/photo')
  removePhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<MenuItemView> {
    return this.menu.removePhoto(user.id, id);
  }

  @Put('items/:id/option-groups')
  replaceOptionGroups(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceOptionGroupsDto,
  ): Promise<MenuItemView> {
    return this.menu.replaceOptionGroups(user.id, id, dto);
  }
}
