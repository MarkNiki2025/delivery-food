import { HttpStatus, Injectable } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { AppException } from '@/common/errors/app.exception.js';
import { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { PublicUser, Session } from './auth.types.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { toPublicUser, TokensService } from './tokens.service.js';

@Injectable()
export class AuthService {
  private readonly dummyHash = hash('timing-equalizer-password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  async register(dto: RegisterDto): Promise<Session> {
    const passwordHash = await hash(dto.password);
    const {email, name, phone } = dto;
    try {
      const user = await this.prisma.user.create({
        data: { email,name,phone,passwordHash },
      });
      return await this.tokens.createSession(user);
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
    return this.tokens.createSession(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    return toPublicUser(user);
  }
}
