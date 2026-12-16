import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service.js';

@Global()
@Module({
  providers: [
    {
      provide: StorageService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new StorageService(config.getOrThrow<string>('UPLOADS_DIR')),
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
