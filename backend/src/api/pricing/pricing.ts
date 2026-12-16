import { HttpStatus } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';
import type { CartLineInput, PricedLine, PricedOption } from './pricing.types.js';

export type MenuItemForPricing = {
  id: string;
  name: string;
  price: number;
  isAvailable: boolean;
  optionGroups: { id: string; minSelect: number; maxSelect: number; options: PricedOption[] }[];
};

type InvalidOptionsReason = 'UNKNOWN_OPTION' | 'DUPLICATE_OPTION' | 'TOO_FEW' | 'TOO_MANY';

export function priceLines(lines: CartLineInput[], menu: Map<string, MenuItemForPricing>): PricedLine[] {
  const unavailable = lines
    .filter((line) => !menu.get(line.menuItemId)?.isAvailable)
    .map((line) => line.menuItemId);
  if (unavailable.length > 0) {
    throw new AppException('ITEM_UNAVAILABLE', HttpStatus.UNPROCESSABLE_ENTITY, { menuItemIds: unavailable });
  }
  return lines.map((line) => priceLine(line, menu.get(line.menuItemId)!));
}

function priceLine(line: CartLineInput, item: MenuItemForPricing): PricedLine {
  if (new Set(line.optionIds).size !== line.optionIds.length) {
    throw invalidOptions(item.id, 'DUPLICATE_OPTION');
  }
  const selected = new Set(line.optionIds);
  const options: PricedOption[] = [];
  for (const group of item.optionGroups) {
    const chosen = group.options.filter((option) => selected.has(option.id));
    if (chosen.length < group.minSelect) throw invalidOptions(item.id, 'TOO_FEW', group.id);
    if (chosen.length > group.maxSelect) throw invalidOptions(item.id, 'TOO_MANY', group.id);
    options.push(...chosen);
  }
  if (options.length !== selected.size) throw invalidOptions(item.id, 'UNKNOWN_OPTION');

  const unitPrice = item.price + options.reduce((sum, option) => sum + option.priceDelta, 0);
  return {
    menuItemId: item.id,
    name: item.name,
    unitPrice,
    quantity: line.quantity,
    options: line.optionIds.map((id) => options.find((option) => option.id === id)!),
    lineTotal: unitPrice * line.quantity,
  };
}

function invalidOptions(menuItemId: string, reason: InvalidOptionsReason, groupId?: string): AppException {
  return new AppException('INVALID_OPTIONS', HttpStatus.UNPROCESSABLE_ENTITY, {
    menuItemId,
    reason,
    ...(groupId ? { groupId } : {}),
  });
}
