import {
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  TOKEN_VERIFIER,
  type AuthenticatedUser,
  type TokenVerifier,
} from '../src/auth/auth.types.js';
import { UsersService } from '../src/auth/users.service.js';
import { PlatformRole } from '../src/generated/prisma/client.js';
import { configureApp } from '../src/common/configure-app.js';
import { AppModule } from '../src/app.module.js';
import { EVERGREEN_IVORY_COLORS } from '../src/themes/theme-colors.js';
import { ThemesService } from '../src/themes/themes.service.js';

describe('Themes authorization (e2e)', () => {
  let app: INestApplication<App>;
  const verify = vi.fn<TokenVerifier['verify']>();
  const ensureProfile = vi.fn<UsersService['ensureProfile']>();
  const getProfileWithMemberships =
    vi.fn<UsersService['getProfileWithMemberships']>();

  const getActive = vi.fn<ThemesService['getActive']>();
  const list = vi.fn<ThemesService['list']>();
  const getById = vi.fn<ThemesService['getById']>();
  const create = vi.fn<ThemesService['create']>();
  const update = vi.fn<ThemesService['update']>();
  const duplicate = vi.fn<ThemesService['duplicate']>();
  const apply = vi.fn<ThemesService['apply']>();
  const remove = vi.fn<ThemesService['remove']>();

  const ownerId = '11111111-1111-4111-8111-111111111111';
  const adminId = '22222222-2222-4222-8222-222222222222';
  const residentId = '33333333-3333-4333-8333-333333333333';
  const themeId = 'a1000000-0000-4000-8000-000000000001';

  beforeEach(async () => {
    verify.mockReset();
    ensureProfile.mockReset();
    getProfileWithMemberships.mockReset();
    getActive.mockReset();
    list.mockReset();
    getById.mockReset();
    create.mockReset();
    update.mockReset();
    duplicate.mockReset();
    apply.mockReset();
    remove.mockReset();

    getActive.mockResolvedValue({
      id: themeId,
      name: 'Evergreen & Ivory',
      colors: EVERGREEN_IVORY_COLORS,
      updatedAt: '2026-11-29T00:00:00.000Z',
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue({ verify } satisfies TokenVerifier)
      .overrideProvider(UsersService)
      .useValue({
        ensureProfile,
        getProfileWithMemberships,
      })
      .overrideProvider(ThemesService)
      .useValue({
        getActive,
        list,
        getById,
        create,
        update,
        duplicate,
        apply,
        remove,
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  function mockAuth(user: AuthenticatedUser) {
    verify.mockResolvedValue({
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
    });
    ensureProfile.mockResolvedValue(user);
  }

  const owner: AuthenticatedUser = {
    id: ownerId,
    email: 'owner@example.com',
    displayName: 'Owner',
    platformRole: PlatformRole.PLATFORM_OWNER,
  };

  const admin: AuthenticatedUser = {
    id: adminId,
    email: 'admin@example.com',
    displayName: 'Admin',
    platformRole: null,
  };

  const resident: AuthenticatedUser = {
    id: residentId,
    email: 'resident@example.com',
    displayName: 'Resident',
    platformRole: null,
  };

  it('keeps GET /themes/active public', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/themes/active')
      .expect(200);

    expect(getActive).toHaveBeenCalled();
    expect(response.body.data.name).toBe('Evergreen & Ivory');
  });

  it('rejects unauthenticated access to protected theme routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/themes').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/themes')
      .send({ name: 'X', colors: EVERGREEN_IVORY_COLORS })
      .expect(401);
    await request(app.getHttpServer())
      .post(`/api/v1/themes/${themeId}/apply`)
      .expect(401);
    expect(list).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('rejects invalid bearer tokens on protected theme routes', async () => {
    verify.mockRejectedValue(
      new UnauthorizedException({
        message: 'Invalid or expired access token',
        code: 'UNAUTHORIZED',
      }),
    );

    await request(app.getHttpServer())
      .get('/api/v1/themes')
      .set('Authorization', 'Bearer bad')
      .expect(401);
  });

  it('allows PLATFORM_OWNER to list and mutate themes', async () => {
    mockAuth(owner);
    list.mockResolvedValue({ items: [], activeThemeId: themeId });
    create.mockResolvedValue({
      id: themeId,
      name: 'Cloud Sky',
      description: null,
      colors: EVERGREEN_IVORY_COLORS,
      isSystem: false,
      isActive: false,
      contrastWarnings: [],
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    });
    update.mockResolvedValue({
      id: themeId,
      name: 'Cloud Sky',
      description: null,
      colors: EVERGREEN_IVORY_COLORS,
      isSystem: false,
      isActive: false,
      contrastWarnings: [],
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    });
    duplicate.mockResolvedValue({
      id: 'a1000000-0000-4000-8000-000000000099',
      name: 'Cloud Sky (copy)',
      description: null,
      colors: EVERGREEN_IVORY_COLORS,
      isSystem: false,
      isActive: false,
      contrastWarnings: [],
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    });
    apply.mockResolvedValue({
      id: themeId,
      name: 'Cloud Sky',
      description: null,
      colors: EVERGREEN_IVORY_COLORS,
      isSystem: false,
      isActive: true,
      contrastWarnings: [],
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    });
    remove.mockResolvedValue({ id: themeId });

    await request(app.getHttpServer())
      .get('/api/v1/themes')
      .set('Authorization', 'Bearer owner')
      .expect(200);
    expect(list).toHaveBeenCalled();

    await request(app.getHttpServer())
      .post('/api/v1/themes')
      .set('Authorization', 'Bearer owner')
      .send({ name: 'Cloud Sky', colors: EVERGREEN_IVORY_COLORS })
      .expect(201);
    expect(create).toHaveBeenCalled();

    await request(app.getHttpServer())
      .patch(`/api/v1/themes/${themeId}`)
      .set('Authorization', 'Bearer owner')
      .send({ name: 'Cloud Sky' })
      .expect(200);
    expect(update).toHaveBeenCalled();

    await request(app.getHttpServer())
      .post(`/api/v1/themes/${themeId}/duplicate`)
      .set('Authorization', 'Bearer owner')
      .send({})
      .expect(201);
    expect(duplicate).toHaveBeenCalled();

    await request(app.getHttpServer())
      .post(`/api/v1/themes/${themeId}/apply`)
      .set('Authorization', 'Bearer owner')
      .expect(201);
    expect(apply).toHaveBeenCalled();

    await request(app.getHttpServer())
      .delete(`/api/v1/themes/${themeId}`)
      .set('Authorization', 'Bearer owner')
      .expect(200);
    expect(remove).toHaveBeenCalled();
  });

  it('denies SOCIETY_ADMIN and RESIDENT_USER on protected theme routes', async () => {
    for (const user of [admin, resident]) {
      mockAuth(user);

      await request(app.getHttpServer())
        .get('/api/v1/themes')
        .set('Authorization', 'Bearer member')
        .expect(403);

      await request(app.getHttpServer())
        .get(`/api/v1/themes/${themeId}`)
        .set('Authorization', 'Bearer member')
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/themes')
        .set('Authorization', 'Bearer member')
        .send({ name: 'Hacked', colors: EVERGREEN_IVORY_COLORS })
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/v1/themes/${themeId}`)
        .set('Authorization', 'Bearer member')
        .send({ name: 'Hacked' })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/themes/${themeId}/duplicate`)
        .set('Authorization', 'Bearer member')
        .send({})
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/themes/${themeId}/apply`)
        .set('Authorization', 'Bearer member')
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/v1/themes/${themeId}`)
        .set('Authorization', 'Bearer member')
        .expect(403);
    }

    expect(list).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(duplicate).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
