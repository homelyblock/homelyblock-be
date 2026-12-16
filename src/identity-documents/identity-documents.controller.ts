import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationGuard } from '../authorization/authorization.guard.js';
import { IdentityDocumentsService } from './identity-documents.service.js';

@ApiTags('identity-documents')
@ApiBearerAuth()
@Controller()
@UseGuards(AuthGuard, AuthorizationGuard)
export class IdentityDocumentsController {
  constructor(private readonly documents: IdentityDocumentsService) {}

  @Get('identity-documents/:documentId')
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ description: 'Authorized encrypted identity document download' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<StreamableFile> {
    const file = await this.documents.download(user, documentId);
    return new StreamableFile(file.buffer, {
      type: file.contentType,
      disposition: `inline; filename="${file.filename.replace(/"/g, '')}"`,
    });
  }

  @Delete('identity-documents/:documentId')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    await this.documents.remove(user, documentId);
    return { data: { id: documentId, deleted: true } };
  }
}
