import { Injectable } from '@nestjs/common';
import type { PublicUser } from '@/api/auth/auth.types.js';
import { afterCursor, type CursorPage, toCursorPage } from '@/common/pagination/cursor.js';
import { CursorQueryDto } from '@/common/pagination/cursor-query.dto.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: CursorQueryDto): Promise<CursorPage<PublicUser>> {
    const rows = await this.prisma.user.findMany({
      where: afterCursor(query.cursor),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: { id: true, email: true, name: true, role: true, locale: true, createdAt: true },
    });
    const page = toCursorPage(rows, query.limit);
    return {
      items: page.items.map(({ createdAt: _createdAt, ...user }) => user),
      nextCursor: page.nextCursor,
    };
  }
}
