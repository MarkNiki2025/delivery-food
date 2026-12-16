import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import { AppException } from '@/common/errors/app.exception.js';
import type { User } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { PublicUser, Session } from './auth.types.js';

export const REFRESH_COOKIE = 'qb_refresh';

const DAY_MS = 24 * 60 * 60 * 1000;

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale };
}

@Injectable()
export class TokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async createSession(user: User): Promise<Session> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtlMs());
    await this.prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: this.hash(refreshToken), expiresAt: refreshExpiresAt },
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }),
      user: toPublicUser(user),
      refreshToken,
      refreshExpiresAt,
    };
  }

  async rotate(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw this.invalidRefresh();
    const deleted = await this.prisma.$queryRaw<{ userId: string }[]>`
      DELETE FROM "RefreshToken"
      WHERE "tokenHash" = ${this.hash(refreshToken)} AND "expiresAt" > NOW()
      RETURNING "userId"
    `;
    if (deleted.length === 0) throw this.invalidRefresh();
    const user = await this.prisma.user.findUnique({ where: { id: deleted[0].userId } });
    if (!user) throw this.invalidRefresh();
    return this.createSession(user);
  }

  async revoke(refreshToken: string | undefined, userId: string): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.deleteMany({ where: { tokenHash: this.hash(refreshToken), userId } });
  }

  setCookie(res: Response, session: Session): void {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...this.cookieOptions(), maxAge: this.refreshTtlMs() });
  }

  clearCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV') === 'production',
      path: '/auth',
    };
  }

  private refreshTtlMs(): number {
    return this.config.getOrThrow<number>('REFRESH_TTL_DAYS') * DAY_MS;
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private invalidRefresh(): AppException {
    return new AppException('INVALID_REFRESH_TOKEN', HttpStatus.UNAUTHORIZED);
  }
}
