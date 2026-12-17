-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "acceptDeadline" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OrderStatusHistory" ADD COLUMN     "comment" TEXT;
