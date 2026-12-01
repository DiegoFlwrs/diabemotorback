import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service.js';
import { DataVersionService } from './data-version.service.js';

@Global()
@Module({
  providers: [CacheService, DataVersionService],
  exports: [CacheService, DataVersionService],
})
export class CacheModule {}
