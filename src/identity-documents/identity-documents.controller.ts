import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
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
  @ApiOkResponse({ description: 'Authorized encrypted identity document download' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.documents.download(user, documentId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename.replace(/"/g, '')}"`,
    );
    return file.buffer;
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
