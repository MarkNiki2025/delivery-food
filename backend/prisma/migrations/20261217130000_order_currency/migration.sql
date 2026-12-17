-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "displayCurrency" TEXT NOT NULL DEFAULT 'UAH',
ADD COLUMN     "fxRate" DOUBLE PRECISION;
