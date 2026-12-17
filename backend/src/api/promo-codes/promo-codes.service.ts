import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';
import { Prisma } from '@/generated/prisma/client.js';

@Injectable()
export class PromoCodesService {
  async redeem(tx: Prisma.TransactionClient, args: { promoCodeId: string; userId: string; orderId: string }): Promise<void> {
    try {
      await tx.promoRedemption.create({ data: args });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException('PROMO_ALREADY_USED', HttpStatus.CONFLICT);
      }
      throw error;
    }
    const updated = await tx.$executeRaw`
      UPDATE "PromoCode" SET "usedCount" = "usedCount" + 1
      WHERE id = ${args.promoCodeId} AND "usedCount" < "usageLimit"`;
    if (updated === 0) throw new AppException('PROMO_LIMIT_REACHED', HttpStatus.CONFLICT);
  }

  async release(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const redemption = await tx.promoRedemption.findUnique({ where: { orderId } });
    if (!redemption) return;
    await tx.promoRedemption.delete({ where: { id: redemption.id } });
    await tx.$executeRaw`
      UPDATE "PromoCode" SET "usedCount" = "usedCount" - 1
      WHERE id = ${redemption.promoCodeId} AND "usedCount" > 0`;
  }
}
