import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { toComplaintView } from '@/api/complaints/complaints.service.js';
import type { ComplaintView } from '@/api/complaints/complaints.types.js';
import { RefundsService } from '@/api/refunds/refunds.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { type CursorPage, afterCursor, toCursorPage } from '@/common/pagination/cursor.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { AdminComplaintRow } from './admin-complaints.types.js';
import type { ListAdminComplaintsDto } from './dto/list-admin-complaints.dto.js';
import type { ResolveComplaintDto } from './dto/resolve-complaint.dto.js';

const ROW_INCLUDE = {
  order: {
    select: {
      id: true,
      number: true,
      total: true,
      refundedTotal: true,
      restaurant: { select: { id: true, name: true } },
    },
  },
  client: { select: { id: true, name: true, email: true } },
} satisfies Prisma.ComplaintInclude;

@Injectable()
export class AdminComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refunds: RefundsService,
  ) {}

  async list(query: ListAdminComplaintsDto): Promise<CursorPage<AdminComplaintRow>> {
    const rows = await this.prisma.complaint.findMany({
      where: { AND: [query.status ? { status: query.status } : {}, afterCursor(query.cursor)] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      include: ROW_INCLUDE,
    });
    const page = toCursorPage(rows, query.limit);
    return {
      items: page.items.map(({ order, client, ...complaint }) => ({ ...toComplaintView(complaint), order, client })),
      nextCursor: page.nextCursor,
    };
  }

  async resolve(admin: AuthUser, id: string, dto: ResolveComplaintDto): Promise<ComplaintView> {
    const complaint = await this.prisma.complaint.findUnique({ where: { id }, select: { orderId: true } });
    if (!complaint) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const reason = `complaint: ${dto.resolution}`.slice(0, 200);
    const refund = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.complaint.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: dto.status, resolution: dto.resolution, resolvedById: admin.id, resolvedAt: new Date() },
      });
      if (updated.count === 0) throw new AppException('COMPLAINT_ALREADY_RESOLVED', HttpStatus.CONFLICT);
      await tx.adminAction.create({
        data: {
          adminId: admin.id,
          action: 'complaint.resolve',
          targetType: 'complaint',
          targetId: id,
          payload: { status: dto.status, resolution: dto.resolution, refundAmount: dto.refundAmount ?? null },
        },
      });
      if (!dto.refundAmount) return null;
      return this.refunds.prepare(tx, { orderId: complaint.orderId, amount: dto.refundAmount, reason, actor: admin });
    });
    if (refund) await this.refunds.send(refund);
    return toComplaintView(await this.prisma.complaint.findUniqueOrThrow({ where: { id } }));
  }
}
