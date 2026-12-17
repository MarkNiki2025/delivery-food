import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CurrentUser } from '@/common/decorators/current-user.decorator.js';
import { Roles } from '@/common/decorators/roles.decorator.js';
import { CourierShiftService } from './courier-shift.service.js';
import { UpdateLocationDto } from './dto/update-location.dto.js';

@ApiTags('courier')
@ApiBearerAuth()
@Roles('COURIER')
@Controller('courier')
export class CourierShiftController {
  constructor(private readonly shift: CourierShiftService) {}

  @Post('online')
  @HttpCode(HttpStatus.NO_CONTENT)
  goOnline(@CurrentUser() user: AuthUser): Promise<void> {
    return this.shift.goOnline(user.id);
  }

  @Post('offline')
  @HttpCode(HttpStatus.NO_CONTENT)
  goOffline(@CurrentUser() user: AuthUser): Promise<void> {
    return this.shift.goOffline(user.id);
  }

  @Post('location')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateLocation(@CurrentUser() user: AuthUser, @Body() dto: UpdateLocationDto): Promise<void> {
    await this.shift.updateLocation(user.id, dto);
  }
}
