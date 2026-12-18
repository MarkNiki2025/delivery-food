import { Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { isUUID, validateSync } from 'class-validator';
import type { Server } from 'socket.io';
import { UpdateLocationDto } from '@/api/courier-shift/dto/update-location.dto.js';
import { Public } from '@/common/decorators/public.decorator.js';
import { AppException } from '@/common/errors/app.exception.js';
import type { Role } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import {
  type AuthedSocket,
  COURIER_LOCATIONS,
  type CourierLocations,
  type JoinAck,
  type LocationAck,
  ORDER_VIEWS,
  type OrderViews,
} from './realtime.types.js';

type AccessPayload = { sub: string; role: Role };

const FRONTEND_ORIGINS = [
  process.env.FRONTEND_URL,
  ...(process.env.FRONTEND_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
].filter((origin): origin is string => Boolean(origin));

@Public()
@SkipThrottle()
@WebSocketGateway({ cors: { origin: FRONTEND_ORIGINS, credentials: true } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly moduleRef: ModuleRef,
  ) {}

  afterInit(server: Server): void {
    server.use((socket, next) => {
      const token: unknown = socket.handshake.auth.token;
      if (typeof token !== 'string') return next(new Error('UNAUTHORIZED'));
      this.jwt
        .verifyAsync<AccessPayload>(token, { algorithms: ['HS256'] })
        .then((payload) => {
          (socket as AuthedSocket).data.user = { id: payload.sub, role: payload.role };
          next();
        })
        .catch(() => next(new Error('UNAUTHORIZED')));
    });
  }

  async handleConnection(socket: AuthedSocket): Promise<void> {
    const { user } = socket.data;
    if (user.role === 'COURIER') await socket.join(`courier:${user.id}`);
    if (user.role === 'ADMIN') await socket.join('admin');
    if (user.role === 'RESTAURANT') {
      const restaurant = await this.prisma.restaurant.findUnique({ where: { ownerId: user.id }, select: { id: true } });
      if (restaurant) await socket.join(`restaurant:${restaurant.id}`);
    }
  }

  @SubscribeMessage('order:join')
  async joinOrder(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { orderId?: unknown }): Promise<JoinAck> {
    const orderId = body?.orderId;
    if (typeof orderId !== 'string' || !isUUID(orderId)) return { ok: false, code: 'NOT_FOUND' };
    try {
      const orders = this.moduleRef.get<OrderViews>(ORDER_VIEWS, { strict: false });
      const order = await orders.findVisible(socket.data.user, orderId);
      await socket.join(`order:${orderId}`);
      return { ok: true, historyId: order.historyId, order };
    } catch (error) {
      this.logger.debug(`order:join refused for ${orderId}: ${String(error)}`);
      return { ok: false, code: 'NOT_FOUND' };
    }
  }

  @SubscribeMessage('order:leave')
  async leaveOrder(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { orderId?: unknown }) {
    if (typeof body?.orderId === 'string') await socket.leave(`order:${body.orderId}`);
    return { ok: true };
  }

  @SubscribeMessage('courier:location')
  async courierLocation(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: unknown): Promise<LocationAck> {
    if (socket.data.user.role !== 'COURIER') return { ok: false, code: 'FORBIDDEN' };
    const point = plainToInstance(UpdateLocationDto, body ?? {});
    if (validateSync(point).length > 0) return { ok: false, code: 'VALIDATION_FAILED' };
    try {
      const locations = this.moduleRef.get<CourierLocations>(COURIER_LOCATIONS, { strict: false });
      await locations.updateLocation(socket.data.user.id, { lat: point.lat, lng: point.lng });
      return { ok: true };
    } catch (error) {
      const offline = error instanceof AppException && error.code === 'COURIER_OFFLINE';
      if (offline) return { ok: false, code: 'COURIER_OFFLINE' };
      throw error;
    }
  }
}
