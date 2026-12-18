-- AlterTable
ALTER TABLE "CourierProfile" ADD COLUMN     "balance" INTEGER NOT NULL DEFAULT 0;

UPDATE "CourierProfile" p
SET "balance" = COALESCE((
  SELECT SUM(o."courierEarning") FROM "Order" o
  WHERE o."courierId" = p."userId" AND o."status" = 'DELIVERED'
), 0) + COALESCE((
  SELECT SUM(pay."amount") FROM "Payment" pay JOIN "Order" o ON o."id" = pay."orderId"
  WHERE o."courierId" = p."userId" AND pay."type" = 'TIP' AND pay."status" = 'SUCCEEDED'
), 0);
