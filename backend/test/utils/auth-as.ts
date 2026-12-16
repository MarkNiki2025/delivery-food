import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@/generated/prisma/client.js';
import type { PrismaService } from '@/infra/prisma/prisma.service.js';

export async function tokenFor(app: INestApplication, user: { id: string; role: Role }): Promise<string> {
  return app.get(JwtService).signAsync({ sub: user.id, role: user.role });
}

export async function createClientTokens(app: INestApplication, prisma: PrismaService, count: number): Promise<string[]> {
  const tokens: string[] = [];
  for (let index = 0; index < count; index++) {
    const user = await prisma.user.create({
      data: {
        email: `client-${randomUUID()}@quickbite.test`,
        name: `Client ${index + 1}`,
        passwordHash: 'not-used',
        role: Role.CLIENT,
      },
    });
    tokens.push(await tokenFor(app, user));
  }
  return tokens;
}
