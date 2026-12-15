import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { IdentityDocumentsModule } from '../identity-documents/identity-documents.module.js';
import { SecurityGuardsController } from './security-guards.controller.js';
import { SecurityGuardsService } from './security-guards.service.js';

@Module({
  imports: [AuthModule, AuthorizationModule, IdentityDocumentsModule],
  controllers: [SecurityGuardsController],
  providers: [SecurityGuardsService],
  exports: [SecurityGuardsService],
})
export class SecurityGuardsModule {}
