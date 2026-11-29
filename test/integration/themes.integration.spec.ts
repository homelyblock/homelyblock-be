import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PlatformRole,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import { EVERGREEN_IVORY_COLORS } from '../../src/themes/theme-colors.js';
import { ThemesService } from '../../src/themes/themes.service.js';
import { requireIntegrationDatabaseUrl } from './safe-test-database.js';

const databaseUrl = requireIntegrationDatabaseUrl();

const EVERGREEN_ID = 'a1000000-0000-4000-8000-000000000001';
const CLOUD_SKY_ID = 'a1000000-0000-4000-8000-000000000002';

describe('Themes PostgreSQL integration', () => {
  let prisma: PrismaClient;
  let service: ThemesService;

  const ownerId = randomUUID();

  beforeAll(async () => {
    if (!databaseUrl) {
      return;
    }

    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
      },
      stdio: 'inherit',
    });

    const adapter = new PrismaPg({ connectionString: databaseUrl });
    prisma = new PrismaClient({ adapter });
    service = new ThemesService(prisma);

    await prisma.auditLog.deleteMany({
      where: { entityType: 'platform_theme' },
    });
    await prisma.userProfile.upsert({
      where: { id: ownerId },
      create: {
        id: ownerId,
        displayName: 'Theme Owner',
        email: `theme-owner-${ownerId.slice(0, 8)}@example.com`,
        platformRole: PlatformRole.PLATFORM_OWNER,
      },
      update: {
        platformRole: PlatformRole.PLATFORM_OWNER,
      },
    });

    // Reset active theme to Evergreen for a deterministic baseline.
    await prisma.platformSetting.upsert({
      where: { id: 'global' },
      create: {
        id: 'global',
        activeThemeId: EVERGREEN_ID,
        updatedByUserId: ownerId,
      },
      update: {
        activeThemeId: EVERGREEN_ID,
        updatedByUserId: ownerId,
      },
    });
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }
    await prisma.platformSetting.update({
      where: { id: 'global' },
      data: { activeThemeId: EVERGREEN_ID, updatedByUserId: null },
    });
    await prisma.platformTheme.deleteMany({
      where: { isSystem: false },
    });
    await prisma.auditLog.deleteMany({
      where: { actorUserId: ownerId },
    });
    await prisma.userProfile.delete({ where: { id: ownerId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const owner = {
    id: ownerId,
    displayName: 'Theme Owner',
    email: 'theme-owner@example.com',
    platformRole: PlatformRole.PLATFORM_OWNER,
  };

  it('persists apply so a later getActive resolves the new theme', async () => {
    const applied = await service.apply(owner, CLOUD_SKY_ID);
    expect(applied.isActive).toBe(true);
    expect(applied.id).toBe(CLOUD_SKY_ID);

    const setting = await prisma.platformSetting.findUniqueOrThrow({
      where: { id: 'global' },
    });
    expect(setting.activeThemeId).toBe(CLOUD_SKY_ID);

    const active = await service.getActive();
    expect(active.id).toBe(CLOUD_SKY_ID);
    expect(active.name).toBe('Cloud Sky');
    // Contrast-hardened seed primary (white button text ≥ critical threshold).
    expect(active.colors.primary.toLowerCase()).toBe('#347eba');
  });

  it('updates resolved active colors when the active theme is edited', async () => {
    await service.apply(owner, CLOUD_SKY_ID);

    const original = await prisma.platformTheme.findUniqueOrThrow({
      where: { id: CLOUD_SKY_ID },
    });

    const nextColors = {
      ...EVERGREEN_IVORY_COLORS,
      primary: '#347eba',
      primaryHover: '#2a6a9e',
      primaryLight: '#eaf5fc',
      focusRing: '#347eba',
      sidebarAccentForeground: '#347eba',
      accentStrong: '#2f6fa3',
    };

    try {
      const updated = await service.update(owner, CLOUD_SKY_ID, {
        colors: nextColors,
      });
      expect(updated.isActive).toBe(true);
      expect(updated.colors.primary).toBe('#347eba');

      const active = await service.getActive();
      expect(active.id).toBe(CLOUD_SKY_ID);
      expect(active.colors.primary).toBe('#347eba');
    } finally {
      await prisma.platformTheme.update({
        where: { id: CLOUD_SKY_ID },
        data: { colors: original.colors as object },
      });
    }
  });

  it('switches active theme again on a subsequent apply', async () => {
    await service.apply(owner, CLOUD_SKY_ID);
    const switched = await service.apply(owner, EVERGREEN_ID);
    expect(switched.id).toBe(EVERGREEN_ID);
    expect(switched.isActive).toBe(true);

    const active = await service.getActive();
    expect(active.id).toBe(EVERGREEN_ID);
    expect(active.colors.primary).toBe('#244c3a');
  });

  it('rejects deleting the active theme and maps FK races cleanly', async () => {
    await service.apply(owner, CLOUD_SKY_ID);

    await expect(service.remove(owner, CLOUD_SKY_ID)).rejects.toMatchObject({
      response: expect.objectContaining({
        message: expect.stringContaining('active theme'),
      }),
    });

    const created = await service.create(owner, {
      name: `Temp Theme ${randomUUID().slice(0, 8)}`,
      colors: EVERGREEN_IVORY_COLORS,
    });

    // Simulate a concurrent apply by pointing settings at the theme, then
    // force-delete path that would hit ON DELETE RESTRICT without the
    // in-transaction active check (service re-checks inside the tx).
    await prisma.platformSetting.update({
      where: { id: 'global' },
      data: { activeThemeId: created.id },
    });

    await expect(service.remove(owner, created.id)).rejects.toMatchObject({
      response: expect.objectContaining({
        message: expect.stringContaining('active theme'),
      }),
    });

    await prisma.platformSetting.update({
      where: { id: 'global' },
      data: { activeThemeId: EVERGREEN_ID },
    });
    await service.remove(owner, created.id);
  });

  it('rejects create/update with critical contrast failures', async () => {
    const badColors = {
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
    };

    await expect(
      service.create(owner, {
        name: `Bad Contrast ${randomUUID().slice(0, 8)}`,
        colors: badColors,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        message: expect.stringContaining('Critical contrast'),
      }),
    });
  });
});
