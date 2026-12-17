import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator.js';
import { type FxRates, FxService } from './fx.service.js';

@ApiTags('fx')
@Public()
@Controller('fx')
export class FxController {
  constructor(private readonly fx: FxService) {}

  @Get('rates')
  rates(): Promise<FxRates> {
    return this.fx.rates();
  }
}
