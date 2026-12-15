import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { RegularAccessService } from './regular-access.service.js';
import { VisitorsController } from './visitors.controller.js';
import { VisitorsService } from './visitors.service.js';

@Module({
  imports: [AuthModule, AuthorizationModule],
  controllers: [VisitorsController],
  providers: [VisitorsService, RegularAccessService],
  exports: [VisitorsService, RegularAccessService],
})
export class VisitorsModule {}
