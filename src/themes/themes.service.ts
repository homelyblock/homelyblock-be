import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateThemeDto } from './dto/create-theme.dto.js';
import type { DuplicateThemeDto } from './dto/duplicate-theme.dto.js';
import type { UpdateThemeDto } from './dto/update-theme.dto.js';
import {
  EVERGREEN_IVORY_COLORS,
  evaluateContrast,
  parseThemeColors,
  type ThemeColors,
} from './theme-colors.js';
import {
  toActiveThemeDto,
  toThemeDto,
  type ActiveThemeDto,
  type ThemeDto,
} from './themes.mapper.js';

const GLOBAL_SETTING_ID = 'global';
const MIN_THEMES = 1;

@Injectable()
export class ThemesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public: currently applied global theme. Falls back to Evergreen & Ivory. */
  async getActive(): Promise<ActiveThemeDto> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { id: GLOBAL_SETTING_ID },
      include: { activeTheme: true },
    });
    if (setting?.activeTheme) {
      return toActiveThemeDto(setting.activeTheme);
    }
    return {
      id: 'fallback-evergreen-ivory',
      name: 'Evergreen & Ivory',
      colors: EVERGREEN_IVORY_COLORS,
      updatedAt: new Date(0).toISOString(),
    };
  }

  async list(): Promise<{ items: ThemeDto[]; activeThemeId: string | null }> {
    const [themes, setting] = await Promise.all([
      this.prisma.platformTheme.findMany({
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      }),
    ]);
    const activeThemeId = setting?.activeThemeId ?? null;
    return {
      items: themes.map((theme) => toThemeDto(theme, activeThemeId)),
      activeThemeId,
    };
  }

  async getById(themeId: string): Promise<ThemeDto> {
    const [theme, setting] = await Promise.all([
      this.prisma.platformTheme.findUnique({ where: { id: themeId } }),
      this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      }),
    ]);
    if (!theme) {
      throw new NotFoundException('Theme not found');
    }
    return toThemeDto(theme, setting?.activeThemeId ?? null);
  }

  async create(user: AuthenticatedUser, dto: CreateThemeDto): Promise<ThemeDto> {
    const name = normalizeName(dto.name);
    const colors = assertSavableColors(dto.colors);
    const description = normalizeDescription(dto.description);

    try {
      const theme = await this.prisma.$transaction(async (tx) => {
        const created = await tx.platformTheme.create({
          data: {
            name,
            description,
            colors,
            isSystem: false,
          },
        });
        await tx.auditLog.create({
          data: {
            societyId: null,
            actorUserId: user.id,
            action: 'theme.create',
            entityType: 'platform_theme',
            entityId: created.id,
            metadata: { name: created.name },
          },
        });
        return created;
      });
      const setting = await this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      });
      return toThemeDto(theme, setting?.activeThemeId ?? null);
    } catch (error) {
      throw mapUniqueConflict(error, 'A theme with this name already exists');
    }
  }

  async update(
    user: AuthenticatedUser,
    themeId: string,
    dto: UpdateThemeDto,
  ): Promise<ThemeDto> {
    const existing = await this.prisma.platformTheme.findUnique({
      where: { id: themeId },
    });
    if (!existing) {
      throw new NotFoundException('Theme not found');
    }

    const data: Prisma.PlatformThemeUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = normalizeName(dto.name);
    }
    if (dto.description !== undefined) {
      data.description =
        dto.description === null ? null : normalizeDescription(dto.description);
    }
    if (dto.colors !== undefined) {
      data.colors = assertSavableColors(dto.colors);
    }

    if (Object.keys(data).length === 0) {
      const setting = await this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      });
      return toThemeDto(existing, setting?.activeThemeId ?? null);
    }

    try {
      const theme = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.platformTheme.update({
          where: { id: themeId },
          data,
        });
        await tx.auditLog.create({
          data: {
            societyId: null,
            actorUserId: user.id,
            action: 'theme.update',
            entityType: 'platform_theme',
            entityId: updated.id,
            metadata: {
              fields: Object.keys(dto).filter(
                (key) => dto[key as keyof UpdateThemeDto] !== undefined,
              ),
            },
          },
        });
        return updated;
      });
      const setting = await this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      });
      return toThemeDto(theme, setting?.activeThemeId ?? null);
    } catch (error) {
      throw mapUniqueConflict(error, 'A theme with this name already exists');
    }
  }

  async duplicate(
    user: AuthenticatedUser,
    themeId: string,
    dto: DuplicateThemeDto,
  ): Promise<ThemeDto> {
    const existing = await this.prisma.platformTheme.findUnique({
      where: { id: themeId },
    });
    if (!existing) {
      throw new NotFoundException('Theme not found');
    }

    const colors = parseThemeColors(existing.colors);
    const baseName = dto.name?.trim()
      ? normalizeName(dto.name)
      : uniqueCopyName(existing.name);

    try {
      const theme = await this.prisma.$transaction(async (tx) => {
        const name = await ensureUniqueName(tx, baseName);
        const created = await tx.platformTheme.create({
          data: {
            name,
            description: existing.description
              ? `Copy of ${existing.name}`
              : null,
            colors,
            isSystem: false,
          },
        });
        await tx.auditLog.create({
          data: {
            societyId: null,
            actorUserId: user.id,
            action: 'theme.duplicate',
            entityType: 'platform_theme',
            entityId: created.id,
            metadata: { sourceThemeId: existing.id, name: created.name },
          },
        });
        return created;
      });
      const setting = await this.prisma.platformSetting.findUnique({
        where: { id: GLOBAL_SETTING_ID },
      });
      return toThemeDto(theme, setting?.activeThemeId ?? null);
    } catch (error) {
      throw mapUniqueConflict(error, 'A theme with this name already exists');
    }
  }

  async apply(user: AuthenticatedUser, themeId: string): Promise<ThemeDto> {
    try {
      const theme = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.platformTheme.findUnique({
          where: { id: themeId },
        });
        if (!existing) {
          throw new NotFoundException('Theme not found');
        }

        await tx.platformSetting.upsert({
          where: { id: GLOBAL_SETTING_ID },
          create: {
            id: GLOBAL_SETTING_ID,
            activeThemeId: themeId,
            updatedByUserId: user.id,
          },
          update: {
            activeThemeId: themeId,
            updatedByUserId: user.id,
          },
        });
        await tx.auditLog.create({
          data: {
            societyId: null,
            actorUserId: user.id,
            action: 'theme.apply',
            entityType: 'platform_theme',
            entityId: themeId,
            metadata: { name: existing.name },
          },
        });
        return existing;
      });

      return toThemeDto(theme, themeId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw mapThemeMutationConflict(
        error,
        'Unable to apply this theme. It may have been deleted.',
      );
    }
  }

  async remove(
    user: AuthenticatedUser,
    themeId: string,
  ): Promise<{ id: string }> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const theme = await tx.platformTheme.findUnique({
          where: { id: themeId },
        });
        if (!theme) {
          throw new NotFoundException('Theme not found');
        }

        const setting = await tx.platformSetting.findUnique({
          where: { id: GLOBAL_SETTING_ID },
        });
        if (setting?.activeThemeId === themeId) {
          throw new BadRequestException(
            'Cannot delete the active theme. Apply a different theme first.',
          );
        }

        const total = await tx.platformTheme.count();
        if (total <= MIN_THEMES) {
          throw new BadRequestException(
            'At least one theme must remain available.',
          );
        }

        await tx.auditLog.create({
          data: {
            societyId: null,
            actorUserId: user.id,
            action: 'theme.delete',
            entityType: 'platform_theme',
            entityId: themeId,
            metadata: { name: theme.name },
          },
        });
        await tx.platformTheme.delete({ where: { id: themeId } });
      });
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw mapThemeMutationConflict(
        error,
        'Cannot delete this theme. It may be the active theme or the last remaining theme.',
      );
    }

    return { id: themeId };
  }

  /** Expose contrast evaluation for clients that send draft colors. */
  evaluateDraftColors(raw: unknown) {
    const colors = parseThemeColorsSafe(raw);
    return { colors, contrastWarnings: evaluateContrast(colors) };
  }
}

function normalizeName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    throw new BadRequestException('Theme name must be at least 2 characters');
  }
  return trimmed;
}

function normalizeDescription(
  description: string | null | undefined,
): string | null {
  if (description == null) return null;
  const trimmed = description.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseThemeColorsSafe(raw: unknown): ThemeColors {
  try {
    return parseThemeColors(raw);
  } catch (error) {
    throw new BadRequestException(
      error instanceof Error ? error.message : 'Invalid theme colors',
    );
  }
}

function assertSavableColors(raw: unknown): ThemeColors {
  const colors = parseThemeColorsSafe(raw);
  const critical = evaluateContrast(colors).filter(
    (warning) => warning.severity === 'critical',
  );
  if (critical.length > 0) {
    throw new BadRequestException({
      message: `Critical contrast issues must be fixed before saving: ${critical
        .map((warning) => warning.pair)
        .join('; ')}.`,
      details: critical.map(
        (warning) =>
          `${warning.pair}: ${warning.ratio}:1 (need ${warning.minimum}:1)`,
      ),
    });
  }
  return colors;
}

function uniqueCopyName(name: string): string {
  const suffix = ' (copy)';
  const maxBase = 80 - suffix.length;
  const base = name.length > maxBase ? name.slice(0, maxBase).trimEnd() : name;
  return `${base}${suffix}`;
}

async function ensureUniqueName(
  tx: Prisma.TransactionClient,
  preferred: string,
): Promise<string> {
  let candidate = preferred;
  let attempt = 2;
  while (await tx.platformTheme.findUnique({ where: { name: candidate } })) {
    const suffix = ` (${attempt})`;
    const maxBase = 80 - suffix.length;
    const base =
      preferred.length > maxBase
        ? preferred.slice(0, maxBase).trimEnd()
        : preferred;
    candidate = `${base}${suffix}`;
    attempt += 1;
    if (attempt > 50) {
      throw new ConflictException('Unable to allocate a unique theme name');
    }
  }
  return candidate;
}

function mapUniqueConflict(error: unknown, message: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException(message);
  }
  throw error;
}

function mapThemeMutationConflict(error: unknown, message: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2003' || error.code === 'P2025') {
      throw new ConflictException(message);
    }
    if (error.code === 'P2002') {
      throw new ConflictException(message);
    }
  }
  throw error;
}
