import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationGuard } from '../authorization/authorization.guard.js';
import { RequirePlatformRoles } from '../authorization/require-platform-roles.decorator.js';
import { PlatformRole } from '../authorization/roles.js';
import { CreateThemeDto } from './dto/create-theme.dto.js';
import { DuplicateThemeDto } from './dto/duplicate-theme.dto.js';
import { UpdateThemeDto } from './dto/update-theme.dto.js';
import { ThemesService } from './themes.service.js';

@ApiTags('themes')
@Controller('themes')
export class ThemesController {
  constructor(private readonly themesService: ThemesService) {}

  @Get('active')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Public active platform theme. Used by all surfaces to apply global design tokens.',
  })
  @ApiOkResponse({ description: 'Active theme colors' })
  async getActive() {
    const data = await this.themesService.getActive();
    return { data };
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'List all platform themes (platform owner)' })
  @ApiOkResponse({ description: 'Theme list' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async list() {
    const data = await this.themesService.list();
    return { data };
  }

  @Get(':themeId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'Get a platform theme (platform owner)' })
  @ApiOkResponse({ description: 'Theme detail' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async getById(@Param('themeId', ParseUUIDPipe) themeId: string) {
    const data = await this.themesService.getById(themeId);
    return { data };
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'Create a platform theme (platform owner)' })
  @ApiCreatedResponse({ description: 'Theme created' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateThemeDto,
  ) {
    const data = await this.themesService.create(user, body);
    return { data };
  }

  @Patch(':themeId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'Update a platform theme (platform owner)' })
  @ApiOkResponse({ description: 'Theme updated' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('themeId', ParseUUIDPipe) themeId: string,
    @Body() body: UpdateThemeDto,
  ) {
    const data = await this.themesService.update(user, themeId, body);
    return { data };
  }

  @Post(':themeId/duplicate')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'Duplicate a platform theme (platform owner)' })
  @ApiCreatedResponse({ description: 'Theme duplicated' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async duplicate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('themeId', ParseUUIDPipe) themeId: string,
    @Body() body: DuplicateThemeDto,
  ) {
    const data = await this.themesService.duplicate(user, themeId, body);
    return { data };
  }

  @Post(':themeId/apply')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({
    summary: 'Apply a theme globally to the entire platform (platform owner)',
  })
  @ApiOkResponse({ description: 'Theme applied globally' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async apply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('themeId', ParseUUIDPipe) themeId: string,
  ) {
    const data = await this.themesService.apply(user, themeId);
    return { data };
  }

  @Delete(':themeId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, AuthorizationGuard)
  @RequirePlatformRoles(PlatformRole.PLATFORM_OWNER)
  @ApiOperation({ summary: 'Delete a platform theme (platform owner)' })
  @ApiOkResponse({ description: 'Theme deleted' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Caller is not a platform owner' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('themeId', ParseUUIDPipe) themeId: string,
  ) {
    const data = await this.themesService.remove(user, themeId);
    return { data };
  }
}
