import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationGuard } from '../authorization/authorization.guard.js';
import { IdentityDocumentType } from '../generated/prisma/client.js';
import { MAX_IDENTITY_DOCUMENT_BYTES } from '../identity-documents/storage/identity-document-storage.js';
import { UpdateGuardProfileDto } from './dto/update-guard-profile.dto.js';
import { SecurityGuardsService } from './security-guards.service.js';

@ApiTags('security-guards')
@ApiBearerAuth()
@Controller()
@UseGuards(AuthGuard, AuthorizationGuard)
export class SecurityGuardsController {
  constructor(private readonly guards: SecurityGuardsService) {}

  @Get('societies/:societyId/members/:membershipId/guard-profile')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    const data = await this.guards.getByMembership(
      user,
      societyId,
      membershipId,
    );
    return { data };
  }

  @Patch('societies/:societyId/members/:membershipId/guard-profile')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() body: UpdateGuardProfileDto,
  ) {
    const data = await this.guards.updateByMembership(
      user,
      societyId,
      membershipId,
      body,
    );
    return { data };
  }

  @Get('societies/:societyId/members/:membershipId/guard-profile/identity-documents')
  async listDocs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    const data = await this.guards.listIdentityDocuments(
      user,
      societyId,
      membershipId,
    );
    return { data };
  }

  @Post('societies/:societyId/members/:membershipId/guard-profile/identity-documents')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'documentType', 'consent'],
      properties: {
        file: { type: 'string', format: 'binary' },
        documentType: {
          type: 'string',
          enum: Object.values(IdentityDocumentType),
        },
        documentSide: {
          type: 'string',
          enum: ['SINGLE', 'FRONT', 'BACK'],
        },
        consent: { type: 'string' },
        displayLastFour: {
          type: 'string',
          description: 'Last 4 digits only; full Aadhaar is never stored',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IDENTITY_DOCUMENT_BYTES },
    }),
  )
  async uploadDoc(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @UploadedFile()
    file: {
      buffer: Buffer;
      mimetype: string;
      originalname: string;
      size: number;
    },
    @Body('documentType') documentType: IdentityDocumentType,
    @Body('consent') consentRaw: string,
    @Body('displayLastFour') displayLastFour?: string,
    @Body('documentSide') documentSide?: string,
  ) {
    const consent = consentRaw === 'true' || consentRaw === '1';
    const data = await this.guards.uploadIdentityDocument(
      user,
      societyId,
      membershipId,
      file,
      documentType,
      consent,
      displayLastFour,
      documentSide,
    );
    return { data };
  }
}
