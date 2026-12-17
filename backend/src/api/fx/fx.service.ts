import { HttpStatus } from '@nestjs/common';
import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import { AppException } from '@/common/errors/app.exception.js';

export const FX_CURRENCIES = ['PLN', 'EUR', 'USD'] as const;

type FxCurrency = (typeof FX_CURRENCIES)[number];

export const DISPLAY_CURRENCIES = ['UAH', ...FX_CURRENCIES] as const;

export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export type FxRates = {
  base: 'UAH';
  date: string;
  rates: Record<FxCurrency, number>;
  updatedAt: string;
};

export type FxCache = {
  get(key: string): Promise<string | null>;
  setFresh(key: string, value: string): Promise<void>;
  setLast(key: string, value: string): Promise<void>;
};

type NbuRate = { exchangedate: string; cc: string; rate_per_unit: number };

const FRESH_KEY = 'fx:rates';
const LAST_KEY = 'fx:rates:last';
const KYIV = 'Europe/Kyiv';
const TIMEOUT_MS = 3000;

export class FxService {
  constructor(
    private readonly cache: FxCache,
    private readonly nbuUrl: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async rates(): Promise<FxRates> {
    const fresh = await this.cache.get(FRESH_KEY);
    if (fresh) return JSON.parse(fresh) as FxRates;
    try {
      const rates = await this.fromNbu();
      const value = JSON.stringify(rates);
      await this.cache.setFresh(FRESH_KEY, value);
      await this.cache.setLast(LAST_KEY, value);
      return rates;
    } catch {
      const last = await this.cache.get(LAST_KEY);
      if (last) return JSON.parse(last) as FxRates;
      throw new AppException('FX_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  async snapshot(currency: DisplayCurrency = 'UAH'): Promise<{ displayCurrency: DisplayCurrency; fxRate: number | null }> {
    if (currency === 'UAH') return { displayCurrency: 'UAH', fxRate: null };
    try {
      return { displayCurrency: currency, fxRate: (await this.rates()).rates[currency] };
    } catch {
      return { displayCurrency: 'UAH', fxRate: null };
    }
  }

  private async fromNbu(): Promise<FxRates> {
    const day = format(new TZDate(Date.now(), KYIV), 'yyyyMMdd');
    const params = new URLSearchParams({ start: day, end: day, sort: 'exchangedate', order: 'desc' });
    const res = await this.fetcher(`${this.nbuUrl}?${params}&json`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`NBU answered ${res.status}`);
    const body = (await res.json()) as NbuRate[];
    const pick = (cc: FxCurrency) => {
      const rate = body.find((item) => item.cc === cc)?.rate_per_unit;
      if (!rate || rate <= 0) throw new Error(`NBU has no ${cc} rate`);
      return rate;
    };
    const [dd, mm, yyyy] = body[0].exchangedate.split('.');
    return {
      base: 'UAH',
      date: `${yyyy}-${mm}-${dd}`,
      rates: { PLN: pick('PLN'), EUR: pick('EUR'), USD: pick('USD') },
      updatedAt: new Date().toISOString(),
    };
  }
}
