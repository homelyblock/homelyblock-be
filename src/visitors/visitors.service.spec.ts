import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  MembershipRole,
  MembershipStatus,
  PlatformRole,
  UnitStatus,
  VisitorEntryType,
  VisitorStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { VisitorsService } from './visitors.service.js';

describe('VisitorsService', () => {
  const societyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const buildingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const unitId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const otherUnitId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const visitorId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

  const resident: AuthenticatedUser = {
    id: '22222222-2222-4222-8222-222222222222',
    displayName: 'Resident',
    email: 'r@example.com',
    platformRole: null,
  };
  const admin: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Admin',
    email: 'a@example.com',
    platformRole: null,
  };

  const assertCanAdministerSociety = vi.fn();
  const assertCanViewSociety = vi.fn();
  const assertCanGateSociety = vi.fn();
  const assertCanAccessSocietyWorkspace = vi.fn();
  const ensureSocietyExists = vi.fn();
  const membershipFindFirst = vi.fn();
  const unitFindFirst = vi.fn();
  const visitorCreate = vi.fn();
  const visitorFindUnique = vi.fn();
  const visitorUpdate = vi.fn();
  const visitorUpdateMany = vi.fn();
  const visitorCount = vi.fn();
  const visitorFindMany = vi.fn();
  const auditCreate = vi.fn();
  const transaction = vi.fn();

  let service: VisitorsService;

  const future = new Date(Date.now() + 3_600_000).toISOString();

  const baseVisitor = {
    id: visitorId,
    societyId,
    buildingId,
    unitId,
    visitorName: 'Guest',
    visitorPhone: '+919876543210',
    purpose: 'Visit',
    expectedAt: new Date(future),
    vehicleNumber: null,
    notes: null,
    entryType: VisitorEntryType.EXPECTED,
    status: VisitorStatus.PENDING,
    createdByUserId: resident.id,
    decisionByUserId: null,
    decisionAt: null,
    checkedInAt: null,
    checkedOutAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    unit: { unitNumber: '101' },
    building: { code: 'A' },
  };

  beforeEach(() => {
    assertCanAdministerSociety.mockReset().mockResolvedValue(undefined);
    assertCanViewSociety.mockReset().mockResolvedValue({
      id: 'm1',
      societyId,
      userId: resident.id,
      role: MembershipRole.RESIDENT_USER,
      status: MembershipStatus.ACTIVE,
      primaryUnitId: unitId,
    });
    assertCanGateSociety.mockReset().mockResolvedValue({
      id: 'm-gate',
      societyId,
      userId: 'admin',
      role: MembershipRole.SOCIETY_ADMIN,
      status: MembershipStatus.ACTIVE,
      primaryUnitId: null,
    });
    assertCanAccessSocietyWorkspace.mockReset().mockResolvedValue({
      id: 'm1',
      societyId,
      userId: resident.id,
      role: MembershipRole.RESIDENT_USER,
      status: MembershipStatus.ACTIVE,
      primaryUnitId: unitId,
    });
    ensureSocietyExists.mockReset().mockResolvedValue(undefined);
    for (const fn of [
      membershipFindFirst,
      unitFindFirst,
      visitorCreate,
      visitorFindUnique,
      visitorUpdate,
      visitorUpdateMany,
      visitorCount,
      visitorFindMany,
      auditCreate,
      transaction,
    ]) {
      fn.mockReset();
    }
    auditCreate.mockResolvedValue({});
    visitorUpdateMany.mockResolvedValue({ count: 0 });

    service = new VisitorsService(
      {
        societyMembership: { findFirst: membershipFindFirst },
        unit: { findFirst: unitFindFirst },
        visitor: {
          create: visitorCreate,
          findUnique: visitorFindUnique,
          update: visitorUpdate,
          updateMany: visitorUpdateMany,
          count: visitorCount,
          findMany: visitorFindMany,
        },
        auditLog: { create: auditCreate },
        $transaction: transaction,
      } as unknown as PrismaService,
      {
        assertCanAdministerSociety,
        assertCanViewSociety,
        assertCanGateSociety,
        assertCanAccessSocietyWorkspace,
        ensureSocietyExists,
      } as unknown as AuthorizationService,
    );
  });

  it('creates expected visitors from the resident primary unit', async () => {
    membershipFindFirst.mockResolvedValue({
      id: 'm1',
      primaryUnitId: unitId,
      primaryUnit: {
        id: unitId,
        buildingId,
        status: UnitStatus.ACTIVE,
      },
    });
    visitorCreate.mockResolvedValue(baseVisitor);

    const result = await service.createExpected(resident, societyId, {
      visitorName: 'Guest',
      visitorPhone: '+91 98765 43210',
      purpose: 'Visit',
      expectedAt: future,
    });

    expect(visitorCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          societyId,
          unitId,
          buildingId,
          entryType: VisitorEntryType.EXPECTED,
          status: VisitorStatus.PENDING,
          createdByUserId: resident.id,
        }),
      }),
    );
    expect(result.status).toBe(VisitorStatus.PENDING);
  });

  it('does not store an expected time that has no timezone offset', async () => {
    membershipFindFirst.mockResolvedValue({
      id: 'm1',
      primaryUnitId: unitId,
      primaryUnit: {
        id: unitId,
        buildingId,
        status: UnitStatus.ACTIVE,
      },
    });

    await expect(
      service.createExpected(resident, societyId, {
        visitorName: 'Guest',
        visitorPhone: '+919876543210',
        purpose: 'Visit',
        expectedAt: '2026-01-16T00:00:00',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(visitorCreate).not.toHaveBeenCalled();
  });

  it('rejects expected registration without a primary unit', async () => {
    membershipFindFirst.mockResolvedValue({
      id: 'm1',
      primaryUnitId: null,
      primaryUnit: null,
    });

    await expect(
      service.createExpected(resident, societyId, {
        visitorName: 'Guest',
        visitorPhone: '+919876543210',
        purpose: 'Visit',
        expectedAt: future,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates walk-ins as PENDING for a society unit', async () => {
    unitFindFirst.mockResolvedValue({
      id: unitId,
      buildingId,
      status: UnitStatus.ACTIVE,
    });
    visitorCreate.mockResolvedValue({
      ...baseVisitor,
      entryType: VisitorEntryType.WALK_IN,
      createdByUserId: admin.id,
    });

    const result = await service.createWalkIn(admin, societyId, {
      unitId,
      visitorName: 'Courier',
      visitorPhone: '+919811122233',
      purpose: 'Delivery',
    });

    expect(assertCanGateSociety).toHaveBeenCalled();
    expect(result.entryType).toBe(VisitorEntryType.WALK_IN);
    expect(result.status).toBe(VisitorStatus.PENDING);
  });

  it('lets a security guard create walk-ins and denies approve', async () => {
    const guard: AuthenticatedUser = {
      id: '33333333-3333-4333-8333-333333333333',
      displayName: 'Guard',
      email: 'guard@example.com',
      platformRole: null,
    };
    assertCanGateSociety.mockResolvedValue({
      id: 'm-guard',
      societyId,
      userId: guard.id,
      role: MembershipRole.SECURITY_GUARD,
      status: MembershipStatus.ACTIVE,
      primaryUnitId: null,
    });
    unitFindFirst.mockResolvedValue({
      id: unitId,
      buildingId,
      status: UnitStatus.ACTIVE,
    });
    visitorCreate.mockResolvedValue({
      ...baseVisitor,
      entryType: VisitorEntryType.WALK_IN,
      createdByUserId: guard.id,
    });

    const result = await service.createWalkIn(guard, societyId, {
      unitId,
      visitorName: 'Courier',
      visitorPhone: '+919811122233',
      purpose: 'Delivery',
    });
    expect(result.entryType).toBe(VisitorEntryType.WALK_IN);

    visitorFindUnique.mockResolvedValue(baseVisitor);
    membershipFindFirst.mockResolvedValue(null);
    await expect(service.approve(guard, visitorId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('prevents approving visitors for another unit', async () => {
    visitorFindUnique.mockResolvedValue(baseVisitor);
    membershipFindFirst.mockResolvedValue(null);

    await expect(service.approve(resident, visitorId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('does not let a platform owner approve a visitor without the unit membership', async () => {
    visitorFindUnique.mockResolvedValue(baseVisitor);
    membershipFindFirst.mockResolvedValue(null);

    await expect(
      service.approve(
        { ...admin, platformRole: PlatformRole.PLATFORM_OWNER },
        visitorId,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ensureSocietyExists).not.toHaveBeenCalled();
  });

  it('enforces check-in and check-out transitions', async () => {
    visitorUpdateMany.mockResolvedValue({ count: 1 });
    visitorFindUnique
      .mockResolvedValueOnce({
        ...baseVisitor,
        status: VisitorStatus.APPROVED,
      })
      .mockResolvedValueOnce({
        ...baseVisitor,
        status: VisitorStatus.CHECKED_IN,
        checkedInAt: new Date(),
      });

    await service.checkIn(admin, visitorId);
    expect(visitorUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: visitorId,
          status: VisitorStatus.APPROVED,
        }),
        data: expect.objectContaining({
          status: VisitorStatus.CHECKED_IN,
        }),
      }),
    );

    visitorFindUnique.mockResolvedValue({
      ...baseVisitor,
      status: VisitorStatus.PENDING,
    });
    await expect(service.checkIn(admin, visitorId)).rejects.toBeInstanceOf(
      ConflictException,
    );

    visitorFindUnique.mockResolvedValue({
      ...baseVisitor,
      status: VisitorStatus.APPROVED,
    });
    await expect(service.checkOut(admin, visitorId)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('hides visitors from other units with not found', async () => {
    visitorFindUnique.mockResolvedValue({
      ...baseVisitor,
      unitId: otherUnitId,
    });
    membershipFindFirst.mockResolvedValue({
      role: MembershipRole.RESIDENT_USER,
      primaryUnitId: unitId,
    });

    await expect(service.getById(resident, visitorId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  describe('security guard gate operations', () => {
    const otherSocietyId = '99999999-9999-4999-8999-999999999999';
    const guard: AuthenticatedUser = {
      id: '33333333-3333-4333-8333-333333333333',
      displayName: 'Guard',
      email: 'guard@example.com',
      platformRole: null,
    };
    const guardMembership = {
      id: 'm-guard',
      societyId,
      userId: guard.id,
      role: MembershipRole.SECURITY_GUARD,
      status: MembershipStatus.ACTIVE,
      primaryUnitId: null,
    };

    beforeEach(() => {
      assertCanAccessSocietyWorkspace.mockResolvedValue(guardMembership);
      assertCanGateSociety.mockResolvedValue(guardMembership);
      transaction.mockImplementation(async (ops: unknown) => {
        if (Array.isArray(ops)) {
          return Promise.all(ops);
        }
        throw new Error('unexpected interactive transaction in test');
      });
      visitorUpdateMany.mockResolvedValue({ count: 0 });
      membershipFindFirst.mockImplementation(
        async (args?: {
          where?: { role?: unknown; societyId?: string };
        }) => {
          if (args?.where?.societyId && args.where.societyId !== societyId) {
            return null;
          }
          if (args?.where?.role === MembershipRole.SOCIETY_ADMIN) return null;
          if (args?.where?.role === MembershipRole.SECURITY_GUARD) {
            return guardMembership;
          }
          return null;
        },
      );
    });

    it('lists society-wide expected visitors with masked phones', async () => {
      visitorCount.mockResolvedValue(1);
      visitorFindMany.mockResolvedValue([baseVisitor]);

      const result = await service.list(guard, societyId, {
        status: VisitorStatus.APPROVED,
      });

      expect(assertCanAccessSocietyWorkspace).toHaveBeenCalledWith(
        guard,
        societyId,
      );
      expect(visitorFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            societyId,
            status: VisitorStatus.APPROVED,
          }),
        }),
      );
      expect(visitorFindMany.mock.calls[0][0].where.unitId).toBeUndefined();
      expect(result.items).toHaveLength(1);
      expect(result.items[0].visitorPhone).toMatch(/\*+3210$/);
      expect(result.items[0]).not.toHaveProperty('residentName');
    });

    it('returns visitor detail and history fields for gate operators', async () => {
      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        status: VisitorStatus.CHECKED_OUT,
        checkedInAt: new Date('2026-12-01T10:00:00.000Z'),
        checkedOutAt: new Date('2026-12-01T12:00:00.000Z'),
      });
      membershipFindFirst.mockResolvedValue(guardMembership);

      const dto = await service.getById(guard, visitorId);
      expect(dto.status).toBe(VisitorStatus.CHECKED_OUT);
      expect(dto.visitorPhone).toBe('+919876543210');
      expect(dto.checkedInAt).toBeTruthy();
      expect(dto.checkedOutAt).toBeTruthy();
      expect(dto).not.toHaveProperty('household');
      expect(dto).not.toHaveProperty('billing');
    });

    it('checks in approved visitors and checks out checked-in visitors', async () => {
      visitorUpdateMany.mockResolvedValue({ count: 1 });
      visitorFindUnique
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.APPROVED,
        })
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CHECKED_IN,
          checkedInAt: new Date(),
        });

      await service.checkIn(guard, visitorId);
      expect(assertCanGateSociety).toHaveBeenCalledWith(guard, societyId);
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'visitor.check_in' }),
        }),
      );

      visitorFindUnique
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CHECKED_IN,
          checkedInAt: new Date(),
        })
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CHECKED_OUT,
          checkedInAt: new Date(),
          checkedOutAt: new Date(),
        });

      await service.checkOut(guard, visitorId);
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'visitor.check_out' }),
        }),
      );
    });

    it('cancels own walk-in in PENDING and APPROVED with audit', async () => {
      for (const status of [VisitorStatus.PENDING, VisitorStatus.APPROVED]) {
        auditCreate.mockClear();
        visitorUpdateMany.mockResolvedValue({ count: 1 });
        const ownWalkIn = {
          ...baseVisitor,
          entryType: VisitorEntryType.WALK_IN,
          createdByUserId: guard.id,
          status,
        };
        visitorFindUnique
          .mockResolvedValueOnce(ownWalkIn)
          .mockResolvedValueOnce({
            ...ownWalkIn,
            status: VisitorStatus.CANCELLED,
          });

        const result = await service.cancel(guard, visitorId);
        expect(result.status).toBe(VisitorStatus.CANCELLED);
        expect(auditCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              actorUserId: guard.id,
              action: 'visitor.cancel',
              metadata: { previousStatus: status },
            }),
          }),
        );
      }
    });

    it('denies cancelling resident, other-guard, or admin-created visitors', async () => {
      const otherGuardId = '44444444-4444-4444-8444-444444444444';

      for (const visitor of [
        {
          ...baseVisitor,
          entryType: VisitorEntryType.EXPECTED,
          createdByUserId: resident.id,
        },
        {
          ...baseVisitor,
          entryType: VisitorEntryType.WALK_IN,
          createdByUserId: otherGuardId,
        },
        {
          ...baseVisitor,
          entryType: VisitorEntryType.WALK_IN,
          createdByUserId: admin.id,
        },
      ]) {
        visitorFindUnique.mockResolvedValue(visitor);
        await expect(service.cancel(guard, visitorId)).rejects.toSatisfy(
          (error: ForbiddenException) => {
            expect(error.getResponse()).toMatchObject({
              message:
                'Security guards can only cancel walk-in visitors they registered',
              code: 'FORBIDDEN',
            });
            return true;
          },
        );
      }
    });

    it('denies cross-society cancellation of the guard own walk-in', async () => {
      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        societyId: otherSocietyId,
        entryType: VisitorEntryType.WALK_IN,
        createdByUserId: guard.id,
      });
      await expect(service.cancel(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('denies cancellation for CHECKED_IN and other terminal states', async () => {
      for (const status of [
        VisitorStatus.CHECKED_IN,
        VisitorStatus.CHECKED_OUT,
        VisitorStatus.REJECTED,
        VisitorStatus.CANCELLED,
        VisitorStatus.EXPIRED,
      ]) {
        visitorFindUnique.mockResolvedValue({
          ...baseVisitor,
          entryType: VisitorEntryType.WALK_IN,
          createdByUserId: guard.id,
          status,
          checkedInAt:
            status === VisitorStatus.CHECKED_IN ||
            status === VisitorStatus.CHECKED_OUT
              ? new Date()
              : null,
        });
        await expect(service.cancel(guard, visitorId)).rejects.toBeInstanceOf(
          ConflictException,
        );
      }
    });

    it('denies approve and reject', async () => {
      visitorFindUnique.mockResolvedValue(baseVisitor);
      membershipFindFirst.mockResolvedValue(null);

      await expect(service.approve(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(service.reject(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('denies cross-society list, detail, and gate mutations', async () => {
      assertCanAccessSocietyWorkspace.mockRejectedValue(
        new ForbiddenException(),
      );
      await expect(
        service.list(guard, otherSocietyId, {}),
      ).rejects.toBeInstanceOf(ForbiddenException);

      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        societyId: otherSocietyId,
      });
      membershipFindFirst.mockResolvedValue(null);
      await expect(service.getById(guard, visitorId)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      assertCanGateSociety.mockRejectedValue(new ForbiddenException());
      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        societyId: otherSocietyId,
        status: VisitorStatus.APPROVED,
      });
      await expect(service.checkIn(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.createWalkIn(guard, otherSocietyId, {
          unitId,
          visitorName: 'X',
          visitorPhone: '+919811122233',
          purpose: 'Delivery',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('denies suspended or removed guard access', async () => {
      assertCanAccessSocietyWorkspace.mockRejectedValue(
        new ForbiddenException(),
      );
      assertCanGateSociety.mockRejectedValue(new ForbiddenException());

      await expect(service.list(guard, societyId, {})).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.createWalkIn(guard, societyId, {
          unitId,
          visitorName: 'X',
          visitorPhone: '+919811122233',
          purpose: 'Delivery',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        status: VisitorStatus.APPROVED,
      });
      await expect(service.checkIn(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      membershipFindFirst.mockResolvedValue(null);
      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        entryType: VisitorEntryType.WALK_IN,
        createdByUserId: guard.id,
      });
      await expect(service.cancel(guard, visitorId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(service.getById(guard, visitorId)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('cancellation policy by role', () => {
    it('lets a resident cancel their own unit request', async () => {
      visitorUpdateMany.mockResolvedValue({ count: 1 });
      visitorFindUnique
        .mockResolvedValueOnce(baseVisitor)
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CANCELLED,
        });
      membershipFindFirst.mockImplementation(
        async (args?: { where?: { role?: unknown } }) => {
          if (args?.where?.role === MembershipRole.RESIDENT_USER) {
            return { id: 'm-resident' };
          }
          return null;
        },
      );

      const result = await service.cancel(resident, visitorId);
      expect(result.status).toBe(VisitorStatus.CANCELLED);
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorUserId: resident.id,
            action: 'visitor.cancel',
            metadata: { previousStatus: VisitorStatus.PENDING },
          }),
        }),
      );
    });

    it('lets a society admin cancel any PENDING visitor in the society', async () => {
      visitorUpdateMany.mockResolvedValue({ count: 1 });
      visitorFindUnique
        .mockResolvedValueOnce(baseVisitor)
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CANCELLED,
        });
      membershipFindFirst.mockImplementation(
        async (args?: { where?: { role?: unknown } }) => {
          if (args?.where?.role === MembershipRole.SOCIETY_ADMIN) {
            return { id: 'm-admin' };
          }
          return null;
        },
      );

      const result = await service.cancel(admin, visitorId);
      expect(result.status).toBe(VisitorStatus.CANCELLED);
      expect(membershipFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            role: MembershipRole.SOCIETY_ADMIN,
          }),
        }),
      );
    });

    it('lets a platform owner cancel without a society membership', async () => {
      const owner: AuthenticatedUser = {
        ...admin,
        platformRole: PlatformRole.PLATFORM_OWNER,
      };
      visitorUpdateMany.mockResolvedValue({ count: 1 });
      visitorFindUnique
        .mockResolvedValueOnce(baseVisitor)
        .mockResolvedValueOnce({
          ...baseVisitor,
          status: VisitorStatus.CANCELLED,
        });
      membershipFindFirst.mockClear();

      const result = await service.cancel(owner, visitorId);
      expect(result.status).toBe(VisitorStatus.CANCELLED);
      expect(ensureSocietyExists).toHaveBeenCalledWith(societyId);
      expect(membershipFindFirst).not.toHaveBeenCalled();
    });

    it('protects concurrent cancel races with conflict', async () => {
      visitorFindUnique.mockResolvedValue({
        ...baseVisitor,
        entryType: VisitorEntryType.WALK_IN,
        createdByUserId: admin.id,
      });
      membershipFindFirst.mockImplementation(
        async (args?: { where?: { role?: unknown } }) => {
          if (args?.where?.role === MembershipRole.SOCIETY_ADMIN) {
            return { id: 'm-admin' };
          }
          return null;
        },
      );
      visitorUpdateMany.mockResolvedValue({ count: 0 });

      await expect(service.cancel(admin, visitorId)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
