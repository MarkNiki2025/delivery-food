import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import { type Complaint, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { ComplaintView } from './complaints.types.js';
import type { CreateComplaintDto } from './dto/create-complaint.dto.js';

const COMPLAINT_WINDOW_MS = 48 * 60 * 60 * 1000;

export function toComplaintView(complaint: Complaint): ComplaintView {
  const { clientId, resolvedById, ...view } = complaint;

  return {
    ...view,
    createdAt: complaint.createdAt.toISOString(),
    resolvedAt: complaint.resolvedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthUser, orderId: string, dto: CreateComplaintDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, clientId: user.id },
    })
    if (!order) {
      throw new AppException("NOT_FOUND",HttpStatus.NOT_FOUND);
    }
    if(order.deliveredAt) {
      const isFresh = Date.now() - order.deliveredAt.getTime() < COMPLAINT_WINDOW_MS;
      if (!isFresh) {
        throw new AppException("COMPLAINT_NOT_ALLOWED", HttpStatus.CONFLICT, {status: order.status});
      }
    }else {
      throw new AppException("COMPLAINT_NOT_ALLOWED", HttpStatus.CONFLICT, {status: order.status});
    }
    try{
      const complaint = await this.prisma.complaint.create({
        data:{ orderId, clientId: user.id, reason: dto.reason, text: dto.text } 
      })
      return toComplaintView(complaint)
    }catch(err){
      if(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppException("COMPLAINT_EXISTS", HttpStatus.CONFLICT)
      }else{
        throw err;
      }
    }
  }
}
