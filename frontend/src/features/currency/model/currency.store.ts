import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';

export const CURRENCIES = ['UAH', 'PLN', 'EUR', 'USD'] as const;

export type Currency = (typeof CURRENCIES)[number];

type CurrencyState = {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
};

const COOKIE_NAME = 'CURRENCY';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function isCurrency(value: string | undefined): value is Currency {
  return CURRENCIES.some((currency) => currency === value);
}

const cookieStorage: PersistStorage<Pick<CurrencyState, 'currency'>> = {
  getItem: () => {
    const value = document.cookie
      .split('; ')
      .find((part) => part.startsWith(`${COOKIE_NAME}=`))
      ?.slice(COOKIE_NAME.length + 1);
    return isCurrency(value) ? { state: { currency: value } } : null;
  },
  setItem: (_name, { state }) => {
    document.cookie = `${COOKIE_NAME}=${state.currency}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
  },
  removeItem: () => {
    document.cookie = `${COOKIE_NAME}=; path=/; max-age=0`;
  },
};

export const useCurrencyStore = create<CurrencyState>()(
  persist(
    (set) => ({
      currency: 'UAH',
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: COOKIE_NAME,
      storage: cookieStorage,
      partialize: (state) => ({ currency: state.currency }),
      skipHydration: true,
    },
  ),
);
