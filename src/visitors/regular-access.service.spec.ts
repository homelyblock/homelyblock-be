import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  MembershipRole,
  MembershipStatus,
  RegularAccessStatus,
  UnitStatus,
  VisitorClass,
  VisitorStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegularAccessService } from './regular-access.service.js';

describe('RegularAccessService', () => {
  const societyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const accessId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const unitId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const providerId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const buildingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  const admin: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Admin',
    email: 'a@example.com',
    platformRole: null,
  };
  const resident: AuthenticatedUser = {
    id: '22222222-2222-4222-8222-222222222222',
    displayName: 'Resident',
    email: 'r@example.com',
    platformRole: null,
  };
  const guard: AuthenticatedUser = {
    id: '33333333-3333-4333-8333-333333333333',
    displayName: 'Guard',
    email: 'g@example.com',
    platformRole: null,
  };

  const assertCanAccessSocietyWorkspace = vi.fn();
  const assertCanGateSociety = vi.fn();
  const ensureSocietyExists = vi.fn();
  const accessCreate = vi.fn();
  const accessFindUnique = vi.fn();
  const accessUpdate = vi.fn();
  const accessUpdateMany = vi.fn();
  const accessFindMany = vi.fn();
  const accessCount = vi.fn();
  const providerFindFirst = vi.fn();
  const providerFindUnique = vi.fn();
  const unitFindFirst = vi.fn();
  const membershipFindFirst = vi.fn();
  const visitorCreate = vi.fn();
  const auditCreate = vi.fn();
  const transaction = vi.fn();

  let service: RegularAccessService;

  const approvedAccess = {
    id: accessId,
    serviceProviderId: providerId,
    societyId,
    buildingId,
    unitId,
    validFrom: new Date(Date.now() - 60_000),
    validTo: new Date(Date.now() + 86_400_000),
    status: RegularAccessStatus.APPROVED,
    schedule: [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '23:59' }],
    purpose: 'Cook',
    approvedByUserId: resident.id,
    approvedAt: new Date(),
    createdByUserId: resident.id,
    createdAt: new Date(),
    updatedAt: new Date(),
    serviceProvider: { name: 'Ravi Cook', phone: '+919811122233' },
    unit: { unitNumber: '101' },
    building: { code: 'A' },
  };

  beforeEach(() => {
    for (const fn of [
      assertCanAccessSocietyWorkspace,
      assertCanGateSociety,
      ensureSocietyExists,
      accessCreate,
      accessFindUnique,
      accessUpdate,
      accessUpdateMany,
      accessFindMany,
      accessCount,
      providerFindFirst,
      providerFindUnique,
      unitFindFirst,
      membershipFindFirst,
      visitorCreate,
      auditCreate,
      transaction,
    ]) {
      fn.mockReset();
    }
    assertCanAccessSocietyWorkspace.mockResolvedValue({
      role: MembershipRole.SOCIETY_ADMIN,
      status: MembershipStatus.ACTIVE,
    });
    assertCanGateSociety.mockResolvedValue({
      role: MembershipRole.SECURITY_GUARD,
      status: MembershipStatus.ACTIVE,
    });
    auditCreate.mockResolvedValue({});
    accessUpdateMany.mockResolvedValue({ count: 0 });
    transaction.mockImplementation(async (ops: unknown[]) => {
      const results = [];
      for (const op of ops as Array<Promise<unknown>>) {
        results.push(await op);
      }
      return results;
    });

    service = new RegularAccessService(
      {
        regularVisitorAccess: {
          create: accessCreate,
          findUnique: accessFindUnique,
          update: accessUpdate,
          updateMany: accessUpdateMany,
          findMany: accessFindMany,
          count: accessCount,
        },
        serviceProvider: {
          findFirst: providerFindFirst,
          findUnique: providerFindUnique,
        },
        unit: { findFirst: unitFindFirst },
        societyMembership: { findFirst: membershipFindFirst },
        visitor: { create: visitorCreate },
        auditLog: { create: auditCreate },
        $transaction: transaction,
      } as unknown as PrismaService,
      {
        assertCanAccessSocietyWorkspace,
        assertCanGateSociety,
        ensureSocietyExists,
      } as unknown as AuthorizationService,
    );
  });

  it('lets residents create pending regular access for their unit', async () => {
    membershipFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'm1',
        primaryUnitId: unitId,
        role: MembershipRole.RESIDENT_USER,
      });
    providerFindFirst.mockResolvedValue({
      id: providerId,
      phone: '+919811122233',
      name: 'Ravi Cook',
    });
    unitFindFirst.mockResolvedValue({
      id: unitId,
      buildingId,
      status: UnitStatus.ACTIVE,
    });
    accessCreate.mockResolvedValue({
      ...approvedAccess,
      status: RegularAccessStatus.PENDING,
      approvedByUserId: null,
      approvedAt: null,
    });

    const result = await service.create(resident, societyId, {
      serviceProviderId: providerId,
      unitId,
      validFrom: '2026-12-15T00:00:00+05:30',
      validTo: '2027-01-15T00:00:00+05:30',
      schedule: [{ daysOfWeek: [1, 2, 3], startTime: '08:00', endTime: '12:00' }],
      purpose: 'Cook',
    });

    expect(result.status).toBe(RegularAccessStatus.PENDING);
    expect(accessCreate).toHaveBeenCalled();
  });

  it('rejects resident create for another unit', async () => {
    membershipFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'm1',
        primaryUnitId: unitId,
        role: MembershipRole.RESIDENT_USER,
      });
    providerFindFirst.mockResolvedValue({
      id: providerId,
      phone: '+919811122233',
      name: 'Ravi Cook',
    });
    unitFindFirst.mockResolvedValue({
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      buildingId,
      status: UnitStatus.ACTIVE,
    });

    await expect(
      service.create(resident, societyId, {
        serviceProviderId: providerId,
        unitId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        validFrom: '2026-12-15T00:00:00+05:30',
        validTo: '2027-01-15T00:00:00+05:30',
        schedule: [{ daysOfWeek: [1], startTime: '08:00', endTime: '12:00' }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('check-in creates a REGULAR visitor and does not alter grant permanence', async () => {
    accessFindUnique.mockResolvedValue(approvedAccess);
    providerFindUnique.mockResolvedValue({
      name: 'Ravi Cook',
      phone: '+919811122233',
      isActive: true,
    });
    visitorCreate.mockResolvedValue({
      id: 'vvvvvvvv-vvvv-4vvv-8vvv-vvvvvvvvvvvv',
      societyId,
      buildingId,
      unitId,
      visitorName: 'Ravi Cook',
      visitorPhone: '+919811122233',
      purpose: 'Cook',
      expectedAt: new Date(),
      vehicleNumber: null,
      notes: null,
      entryType: 'WALK_IN',
      visitorClass: VisitorClass.REGULAR,
      regularAccessId: accessId,
      status: VisitorStatus.CHECKED_IN,
      createdByUserId: guard.id,
      decisionByUserId: resident.id,
      decisionAt: new Date(),
      checkedInAt: new Date(),
      checkedOutAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      unit: { unitNumber: '101' },
      building: { code: 'A' },
    });

    const visit = await service.checkIn(guard, accessId);
    expect(visit.visitorClass).toBe(VisitorClass.REGULAR);
    expect(visit.regularAccessId).toBe(accessId);
    expect(visit.status).toBe(VisitorStatus.CHECKED_IN);
    expect(accessUpdate).not.toHaveBeenCalled();
  });

  it('rejects check-in when grant is not approved', async () => {
    accessFindUnique.mockResolvedValue({
      ...approvedAccess,
      status: RegularAccessStatus.PENDING,
    });
    await expect(service.checkIn(guard, accessId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('expires overdue approved grants on read', async () => {
    accessFindUnique.mockResolvedValue({
      ...approvedAccess,
      validTo: new Date(Date.now() - 60_000),
    });
    accessUpdateMany.mockResolvedValue({ count: 1 });
    accessFindUnique
      .mockResolvedValueOnce({
        ...approvedAccess,
        validTo: new Date(Date.now() - 60_000),
      })
      .mockResolvedValueOnce({
        ...approvedAccess,
        status: RegularAccessStatus.EXPIRED,
        validTo: new Date(Date.now() - 60_000),
      });
    membershipFindFirst.mockResolvedValue({
      role: MembershipRole.SOCIETY_ADMIN,
      primaryUnitId: null,
    });

    const result = await service.get(admin, accessId);
    expect(result.status).toBe(RegularAccessStatus.EXPIRED);
  });
});
