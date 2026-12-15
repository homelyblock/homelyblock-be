import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationGuard } from '../authorization/authorization.guard.js';
import { IdentityDocumentType } from '../generated/prisma/client.js';
import { MAX_IDENTITY_DOCUMENT_BYTES } from '../identity-documents/storage/identity-document-storage.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { CreateUnitAssociationDto } from './dto/create-unit-association.dto.js';
import { ListServicesQueryDto } from './dto/list-services-query.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServiceDirectoryService } from './service-directory.service.js';

@ApiTags('services')
@ApiBearerAuth()
@Controller()
@UseGuards(AuthGuard, AuthorizationGuard)
export class ServiceDirectoryController {
  constructor(private readonly services: ServiceDirectoryService) {}

  @Get('societies/:societyId/services')
  @ApiOperation({ summary: 'List society service providers (role-scoped)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Query() query: ListServicesQueryDto,
  ) {
    const data = await this.services.list(user, societyId, query);
    return { data };
  }

  @Post('societies/:societyId/services')
  @ApiCreatedResponse({ description: 'Service provider created' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('societyId', ParseUUIDPipe) societyId: string,
    @Body() body: CreateServiceDto,
  ) {
    const data = await this.services.create(user, societyId, body);
    return { data };
  }

  @Get('services/:serviceId')
  @ApiOkResponse({ description: 'Service provider detail' })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.get(user, serviceId);
    return { data };
  }

  @Patch('services/:serviceId')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() body: UpdateServiceDto,
  ) {
    const data = await this.services.update(user, serviceId, body);
    return { data };
  }

  @Patch('services/:serviceId/deactivate')
  async deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.deactivate(user, serviceId);
    return { data };
  }

  @Patch('services/:serviceId/activate')
  async activate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.activate(user, serviceId);
    return { data };
  }

  @Patch('services/:serviceId/verify')
  async verify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.verify(user, serviceId);
    return { data };
  }

  @Patch('services/:serviceId/suspend-verification')
  async suspendVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.suspendVerification(user, serviceId);
    return { data };
  }

  @Post('services/:serviceId/unit-associations')
  async createUnitAssociation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() body: CreateUnitAssociationDto,
  ) {
    const data = await this.services.createUnitAssociation(user, serviceId, body);
    return { data };
  }

  @Patch('service-unit-associations/:associationId/approve')
  async approveAssociation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('associationId', ParseUUIDPipe) associationId: string,
  ) {
    const data = await this.services.decideUnitAssociation(
      user,
      associationId,
      'APPROVED',
    );
    return { data };
  }

  @Patch('service-unit-associations/:associationId/reject')
  async rejectAssociation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('associationId', ParseUUIDPipe) associationId: string,
  ) {
    const data = await this.services.decideUnitAssociation(
      user,
      associationId,
      'REJECTED',
    );
    return { data };
  }

  @Patch('service-unit-associations/:associationId/suspend')
  async suspendAssociation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('associationId', ParseUUIDPipe) associationId: string,
  ) {
    const data = await this.services.decideUnitAssociation(
      user,
      associationId,
      'SUSPENDED',
    );
    return { data };
  }

  @Patch('service-unit-associations/:associationId/end')
  async endAssociation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('associationId', ParseUUIDPipe) associationId: string,
  ) {
    const data = await this.services.decideUnitAssociation(
      user,
      associationId,
      'ENDED',
    );
    return { data };
  }

  @Get('services/:serviceId/identity-documents')
  async listIdentityDocuments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    const data = await this.services.listIdentityDocuments(user, serviceId);
    return { data };
  }

  @Post('services/:serviceId/identity-documents')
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
          description: 'Required FRONT or BACK for Aadhaar',
        },
        consent: { type: 'string', example: 'true' },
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
  async uploadIdentityDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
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
    const data = await this.services.uploadIdentityDocument(
      user,
      serviceId,
      file,
      documentType,
      consent,
      displayLastFour,
      documentSide,
    );
    return { data };
  }
}
