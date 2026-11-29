import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PlatformRole } from '../generated/prisma/client.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVERGREEN_IVORY_COLORS } from './theme-colors.js';
import { ThemesService } from './themes.service.js';

describe('ThemesService', () => {
  const owner: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Owner',
    email: 'owner@example.com',
    platformRole: PlatformRole.PLATFORM_OWNER,
  };

  const themeId = 'a1000000-0000-4000-8000-000000000001';
  const otherThemeId = 'a1000000-0000-4000-8000-000000000002';

  const baseTheme = {
    id: themeId,
    name: 'Evergreen & Ivory',
    description: 'Original',
    colors: EVERGREEN_IVORY_COLORS,
    isSystem: true,
    createdAt: new Date('2026-11-29T00:00:00.000Z'),
    updatedAt: new Date('2026-11-29T00:00:00.000Z'),
  };

  const findUniqueTheme = vi.fn();
  const findUniqueSetting = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const deleteTheme = vi.fn();
  const upsertSetting = vi.fn();
  const auditCreate = vi.fn();
  const transaction = vi.fn();

  let service: ThemesService;

  beforeEach(() => {
    findUniqueTheme.mockReset();
    findUniqueSetting.mockReset();
    findMany.mockReset();
    count.mockReset();
    create.mockReset();
    update.mockReset();
    deleteTheme.mockReset();
    upsertSetting.mockReset();
    auditCreate.mockReset().mockResolvedValue({});
    transaction.mockReset().mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        platformTheme: {
          findUnique: findUniqueTheme,
          create,
          update,
          delete: deleteTheme,
          count,
        },
        platformSetting: {
          findUnique: findUniqueSetting,
          upsert: upsertSetting,
        },
        auditLog: { create: auditCreate },
      }),
    );

    service = new ThemesService({
      platformTheme: {
        findUnique: findUniqueTheme,
        findMany,
        count,
        create,
        update,
        delete: deleteTheme,
      },
      platformSetting: {
        findUnique: findUniqueSetting,
        upsert: upsertSetting,
      },
      auditLog: { create: auditCreate },
      $transaction: transaction,
    } as unknown as PrismaService);
  });

  it('returns active theme from settings', async () => {
    findUniqueSetting.mockResolvedValue({
      id: 'global',
      activeThemeId: themeId,
      activeTheme: baseTheme,
    });

    const result = await service.getActive();
    expect(result.name).toBe('Evergreen & Ivory');
    expect(result.colors.primary).toBe('#244c3a');
  });

  it('falls back when active theme is missing', async () => {
    findUniqueSetting.mockResolvedValue(null);
    const result = await service.getActive();
    expect(result.id).toBe('fallback-evergreen-ivory');
  });

  it('lists themes with active flag', async () => {
    findMany.mockResolvedValue([baseTheme]);
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });

    const result = await service.list();
    expect(result.items[0]?.isActive).toBe(true);
    expect(result.activeThemeId).toBe(themeId);
  });

  it('creates a theme and writes audit', async () => {
    create.mockResolvedValue({
      ...baseTheme,
      id: otherThemeId,
      name: 'Cloud Sky',
      isSystem: false,
    });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });

    const result = await service.create(owner, {
      name: '  Cloud Sky  ',
      description: 'Soft sky',
      colors: EVERGREEN_IVORY_COLORS,
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Cloud Sky',
        isSystem: false,
      }),
    });
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'theme.create' }),
      }),
    );
    expect(result.name).toBe('Cloud Sky');
  });

  it('rejects create when contrast is critically poor', async () => {
    await expect(
      service.create(owner, {
        name: 'Bad Contrast',
        colors: {
          ...EVERGREEN_IVORY_COLORS,
          primary: '#eeeeee',
          primaryForeground: '#ffffff',
          text: '#f5f5f5',
          background: '#ffffff',
          surface: '#ffffff',
          textSecondary: '#f0f0f0',
          sidebarForeground: '#f5f5f5',
          sidebar: '#ffffff',
          sidebarAccentForeground: '#f5f5f5',
          sidebarAccent: '#ffffff',
          topNavText: '#f5f5f5',
          topNav: '#ffffff',
        },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('maps unique name conflicts on create', async () => {
    transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.create(owner, {
        name: 'Evergreen & Ivory',
        colors: EVERGREEN_IVORY_COLORS,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects deleting the active theme', async () => {
    findUniqueTheme.mockResolvedValue(baseTheme);
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });
    count.mockResolvedValue(4);

    await expect(service.remove(owner, themeId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects deleting the last remaining theme', async () => {
    findUniqueTheme.mockResolvedValue({ ...baseTheme, id: otherThemeId });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });
    count.mockResolvedValue(1);

    await expect(service.remove(owner, otherThemeId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('deletes a non-active theme', async () => {
    findUniqueTheme.mockResolvedValue({
      ...baseTheme,
      id: otherThemeId,
      name: 'Cloud Sky',
    });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });
    count.mockResolvedValue(4);
    deleteTheme.mockResolvedValue({});

    const result = await service.remove(owner, otherThemeId);
    expect(result.id).toBe(otherThemeId);
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'theme.delete' }),
      }),
    );
  });

  it('maps FK conflicts on delete to a clean conflict response', async () => {
    findUniqueTheme.mockResolvedValue({
      ...baseTheme,
      id: otherThemeId,
      name: 'Cloud Sky',
    });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });
    count.mockResolvedValue(4);
    deleteTheme.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );

    await expect(service.remove(owner, otherThemeId)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('applies a theme globally', async () => {
    findUniqueTheme.mockResolvedValue({
      ...baseTheme,
      id: otherThemeId,
      name: 'Cloud Sky',
    });
    upsertSetting.mockResolvedValue({});

    const result = await service.apply(owner, otherThemeId);
    expect(result.isActive).toBe(true);
    expect(upsertSetting).toHaveBeenCalled();
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'theme.apply' }),
      }),
    );
  });

  it('maps missing theme during apply to not found inside the transaction', async () => {
    findUniqueTheme.mockResolvedValue(null);
    await expect(service.apply(owner, otherThemeId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws not found for missing theme', async () => {
    findUniqueTheme.mockResolvedValue(null);
    findUniqueSetting.mockResolvedValue(null);
    await expect(service.getById(otherThemeId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates theme colors', async () => {
    findUniqueTheme.mockResolvedValue(baseTheme);
    const nextColors = {
      ...EVERGREEN_IVORY_COLORS,
      primary: '#347eba',
      primaryHover: '#2a6a9e',
      focusRing: '#347eba',
      sidebarAccentForeground: '#347eba',
      accentStrong: '#2f6fa3',
    };
    update.mockResolvedValue({
      ...baseTheme,
      colors: nextColors,
    });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });

    const result = await service.update(owner, themeId, {
      colors: nextColors,
    });
    expect(result.colors.primary).toBe('#347eba');
  });

  it('duplicates a theme with a unique copy name', async () => {
    findUniqueTheme
      .mockResolvedValueOnce(baseTheme)
      .mockResolvedValueOnce({ ...baseTheme, name: 'Evergreen & Ivory (copy)' })
      .mockResolvedValueOnce(null);
    create.mockResolvedValue({
      ...baseTheme,
      id: otherThemeId,
      name: 'Evergreen & Ivory (copy) (2)',
      isSystem: false,
    });
    findUniqueSetting.mockResolvedValue({ activeThemeId: themeId });

    const result = await service.duplicate(owner, themeId, {});
    expect(result.isSystem).toBe(false);
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'theme.duplicate' }),
      }),
    );
  });
});
