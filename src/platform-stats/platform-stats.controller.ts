import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PlatformStatsService } from './platform-stats.service.js';

@ApiTags('platform-stats')
@Controller('platform-stats')
export class PlatformStatsController {
  constructor(private readonly platformStats: PlatformStatsService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Public aggregate counts for the marketing site. Excludes privileged platform accounts. No society-level detail.',
  })
  @ApiOkResponse({ description: 'Aggregate platform activity' })
  async getStats() {
    const data = await this.platformStats.getPublicStats();
    return { data };
  }
}
