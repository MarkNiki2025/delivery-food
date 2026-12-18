export type CourierEarningsPeriod = { earnings: number; tips: number; deliveries: number };

export type CourierEarningsView = {
  balance: number;
  today: CourierEarningsPeriod;
  week: CourierEarningsPeriod;
  recent: { orderId: string; number: number; deliveredAt: string; earning: number; tip: number }[];
};
