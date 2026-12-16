import { AppException } from '@/common/errors/app.exception.js';
import { type MenuItemForPricing, priceLines } from './pricing.js';

const margherita: MenuItemForPricing = {
  id: 'margherita',
  name: 'Маргарита',
  price: 18900,
  isAvailable: true,
  optionGroups: [
    {
      id: 'size',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: 'size-30', name: '30 см', priceDelta: 0 },
        { id: 'size-40', name: '40 см', priceDelta: 8000 },
      ],
    },
    {
      id: 'toppings',
      minSelect: 0,
      maxSelect: 3,
      options: [
        { id: 'cheese', name: 'Додатковий сир', priceDelta: 3000 },
        { id: 'bacon', name: 'Бекон', priceDelta: 4000 },
        { id: 'jalapeno', name: 'Халапеньо', priceDelta: 2500 },
        { id: 'mushrooms', name: 'Гриби', priceDelta: 2500 },
      ],
    },
  ],
};

const cola: MenuItemForPricing = { id: 'cola', name: 'Cola 0.5', price: 4200, isAvailable: true, optionGroups: [] };
const truffle: MenuItemForPricing = { ...cola, id: 'truffle', name: 'Трюфельна', price: 32900, isAvailable: false };

const menu = new Map([margherita, cola, truffle].map((item) => [item.id, item]));

function errorOf(run: () => unknown): AppException {
  try {
    run();
  } catch (error) {
    if (error instanceof AppException) return error;
    throw error;
  }
  throw new Error('expected an AppException');
}

describe('priceLines', () => {
  it('adds option deltas to the unit price and multiplies by quantity', () => {
    const [line] = priceLines([{ menuItemId: 'margherita', quantity: 2, optionIds: ['size-30', 'cheese'] }], menu);
    expect(line).toEqual({
      menuItemId: 'margherita',
      name: 'Маргарита',
      unitPrice: 21900,
      quantity: 2,
      options: [
        { id: 'size-30', name: '30 см', priceDelta: 0 },
        { id: 'cheese', name: 'Додатковий сир', priceDelta: 3000 },
      ],
      lineTotal: 43800,
    });
  });

  it('prices items without options', () => {
    const [line] = priceLines([{ menuItemId: 'cola', quantity: 3, optionIds: [] }], menu);
    expect(line.lineTotal).toBe(12600);
  });

  it.each([
    ['missing required size', ['cheese'], 'TOO_FEW'],
    ['two sizes', ['size-30', 'size-40'], 'TOO_MANY'],
    ['four toppings above max 3', ['size-30', 'cheese', 'bacon', 'jalapeno', 'mushrooms'], 'TOO_MANY'],
    ['the same option twice', ['size-30', 'bacon', 'bacon'], 'DUPLICATE_OPTION'],
    ['an option of another item', ['size-30', 'not-margherita-option'], 'UNKNOWN_OPTION'],
  ])('rejects %s', (_label, optionIds, reason) => {
    const error = errorOf(() => priceLines([{ menuItemId: 'margherita', quantity: 1, optionIds }], menu));
    expect(error.code).toBe('INVALID_OPTIONS');
    expect(error.details).toMatchObject({ menuItemId: 'margherita', reason });
  });

  it('lists every unavailable or unknown item at once', () => {
    const error = errorOf(() =>
      priceLines(
        [
          { menuItemId: 'truffle', quantity: 1, optionIds: [] },
          { menuItemId: 'cola', quantity: 1, optionIds: [] },
          { menuItemId: 'from-another-restaurant', quantity: 1, optionIds: [] },
        ],
        menu,
      ),
    );
    expect(error.code).toBe('ITEM_UNAVAILABLE');
    expect(error.details).toEqual({ menuItemIds: ['truffle', 'from-another-restaurant'] });
  });
});
