import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import type { CookieOptions, Response } from 'express';
import { AppException } from '@/common/errors/app.exception.js';
import { Prisma, type User } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { PublicUser, Session } from './auth.types.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

export const REFRESH_COOKIE = 'qb_refresh';

const DAY_MS = 24 * 60 * 60 * 1000;

function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale };
}

@Injectable()
export class AuthService {
  private readonly dummyHash = hash('timing-equalizer-password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<Session> {
    const passwordHash = await hash(dto.password);
    const {email, name, phone } = dto;
    try {
      const user = await this.prisma.user.create({
        data: { email,name,phone,passwordHash },
      });
      return await this.createSession(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException('EMAIL_TAKEN', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<Session> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const valid = await verify(user?.passwordHash ?? (await this.dummyHash), dto.password);
    if (!user || !valid) {
      throw new AppException('INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }
    return this.createSession(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    return toPublicUser(user);
  }

  async rotate(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw this.invalidRefresh();
    const deleted = await this.prisma.$queryRaw<{ userId: string }[]>`
      DELETE FROM "RefreshToken"
      WHERE "tokenHash" = ${this.hashToken(refreshToken)} AND "expiresAt" > NOW()
      RETURNING "userId"
    `;
    if (deleted.length === 0) throw this.invalidRefresh();
    const user = await this.prisma.user.findUnique({ where: { id: deleted[0].userId } });
    if (!user) throw this.invalidRefresh();
    return this.createSession(user);
  }

  async revoke(refreshToken: string | undefined, userId: string): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.deleteMany({ where: { tokenHash: this.hashToken(refreshToken), userId } });
  }

  setCookie(res: Response, session: Session): void {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...this.cookieOptions(), maxAge: this.refreshTtlMs() });
  }

  clearCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  private async createSession(user: User): Promise<Session> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtlMs());
    await this.prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: this.hashToken(refreshToken), expiresAt: refreshExpiresAt },
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }),
      user: toPublicUser(user),
      refreshToken,
      refreshExpiresAt,
    };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get<boolean>('COOKIE_SECURE') === true,
      path: '/auth',
    };
  }

  private refreshTtlMs(): number {
    return this.config.getOrThrow<number>('REFRESH_TTL_DAYS') * DAY_MS;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private invalidRefresh(): AppException {
    return new AppException('INVALID_REFRESH_TOKEN', HttpStatus.UNAUTHORIZED);
  }
}
