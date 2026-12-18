import { Injectable } from '@nestjs/common';
import { afterCursor, type CursorPage, toCursorPage } from '@/common/pagination/cursor.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { ListUsersDto } from './dto/list-users.dto.js';
import type { AdminUserView } from './users.types.js';
import { AppException } from '@/common/errors/app.exception.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUsersDto): Promise<CursorPage<AdminUserView>> {
    const rows = await this.prisma.user.findMany({
      where: { AND: [this.filters(query), afterCursor(query.cursor)] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        locale: true,
        createdAt: true,
        _count: { select: { orders: true } },
      },
    });
    const page = toCursorPage(rows, query.limit);
    return {
      items: page.items.map(({ _count, ...user }) => ({
        ...user,
        createdAt: user.createdAt.toISOString(),
        ordersCount: _count.orders,
      })),
      nextCursor: page.nextCursor,
    };
  }

  private filters(query: ListUsersDto): Prisma.UserWhereInput {
    const adminTextForFind = query.q?.trim();
    const where: Prisma.UserWhereInput = {};
    if (query.role) {
      where.role = query.role;
    }
    if(adminTextForFind) {
      where.OR = [{email: { contains: adminTextForFind, mode: 'insensitive' }},
                  {name: {contains: adminTextForFind, mode: 'insensitive' }}];
    }
    return where;
  }
}
