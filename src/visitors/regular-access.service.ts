import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import { parseExplicitInstant } from '../common/instant.js';
import {
  MembershipRole,
  MembershipStatus,
  PlatformRole,
  Prisma,
  ProviderKind,
  RegularAccessStatus,
  UnitStatus,
  VisitorClass,
  VisitorEntryType,
  VisitorStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRegularAccessDto } from './dto/create-regular-access.dto.js';
import type { ListRegularAccessQueryDto } from './dto/list-regular-access-query.dto.js';
import {
  toRegularAccessDto,
  type RegularVisitorAccessDto,
  type ScheduleWindow,
} from './regular-access.mapper.js';
import { toVisitorDto, type VisitorDto } from './visitors.mapper.js';

export type PaginatedRegularAccess = {
  items: RegularVisitorAccessDto[];
  page: number;
  limit: number;
  total: number;
};

const accessIncludes = {
  serviceProvider: { select: { name: true, phone: true } },
  unit: { select: { unitNumber: true } },
  building: { select: { code: true } },
} as const;

const visitorIncludes = {
  unit: { select: { unitNumber: true } },
  building: { select: { code: true } },
} as const;

@Injectable()
export class RegularAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
  ) {}

  async list(
    user: AuthenticatedUser,
    societyId: string,
    query: ListRegularAccessQueryDto,
  ): Promise<PaginatedRegularAccess> {
    const membership = await this.authorization.assertCanAccessSocietyWorkspace(
      user,
      societyId,
    );
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const isAdmin = await this.isAdmin(user, societyId, membership?.role);
    const isGate =
      membership?.role === MembershipRole.SECURITY_GUARD || isAdmin;

    await this.expireDueForSociety(societyId);

    const where: Prisma.RegularVisitorAccessWhereInput = {
      societyId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.unitId ? { unitId: query.unitId } : {}),
    };

    if (!isAdmin && !isGate) {
      if (!membership?.primaryUnitId) {
        return { items: [], page, limit, total: 0 };
      }
      where.unitId = membership.primaryUnitId;
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.regularVisitorAccess.count({ where }),
      this.prisma.regularVisitorAccess.findMany({
        where,
        include: accessIncludes,
        orderBy: [{ validTo: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map(toRegularAccessDto),
      page,
      limit,
      total,
    };
  }

  async get(
    user: AuthenticatedUser,
    accessId: string,
  ): Promise<RegularVisitorAccessDto> {
    const access = await this.requireAccess(accessId);
    await this.assertCanViewAccess(user, access);
    const fresh = await this.expireIfDue(access);
    return toRegularAccessDto(fresh);
  }

  async create(
    user: AuthenticatedUser,
    societyId: string,
    dto: CreateRegularAccessDto,
  ): Promise<RegularVisitorAccessDto> {
    const isAdmin = await this.isAdmin(user, societyId);
    const membership = isAdmin
      ? null
      : await this.requireResident(user.id, societyId);

    const provider = await this.prisma.serviceProvider.findFirst({
      where: {
        id: dto.serviceProviderId,
        societyId,
        providerKind: ProviderKind.HOUSEHOLD_STAFF,
        isActive: true,
      },
      select: { id: true, phone: true, name: true },
    });
    if (!provider) {
      throw new BadRequestException({
        message: 'Active household staff provider is required',
        code: 'BAD_REQUEST',
      });
    }

    const unit = await this.prisma.unit.findFirst({
      where: { id: dto.unitId, societyId },
      select: { id: true, buildingId: true, status: true },
    });
    if (!unit || unit.status !== UnitStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Active unit is required',
        code: 'BAD_REQUEST',
      });
    }
    if (!isAdmin && membership?.primaryUnitId !== unit.id) {
      throw new ForbiddenException({
        message: 'Residents can only create regular access for their unit',
        code: 'FORBIDDEN',
      });
    }

    const validFrom = parseExplicitInstant(dto.validFrom, 'validFrom');
    const validTo = parseExplicitInstant(dto.validTo, 'validTo');
    if (validTo.getTime() <= validFrom.getTime()) {
      throw new BadRequestException({
        message: 'validTo must be after validFrom',
        code: 'BAD_REQUEST',
      });
    }
    const schedule = validateSchedule(dto.schedule);

    const created = await this.prisma.regularVisitorAccess.create({
      data: {
        serviceProviderId: provider.id,
        societyId,
        buildingId: unit.buildingId,
        unitId: unit.id,
        validFrom,
        validTo,
        status: isAdmin
          ? RegularAccessStatus.APPROVED
          : RegularAccessStatus.PENDING,
        schedule: schedule as unknown as Prisma.InputJsonValue,
        purpose: optionalTrim(dto.purpose),
        approvedByUserId: isAdmin ? user.id : null,
        approvedAt: isAdmin ? new Date() : null,
        createdByUserId: user.id,
      },
      include: accessIncludes,
    });

    await this.audit(
      user.id,
      societyId,
      'regular_access.create',
      created.id,
      { unitId: unit.id, serviceProviderId: provider.id },
    );
    return toRegularAccessDto(created);
  }

  async decide(
    user: AuthenticatedUser,
    accessId: string,
    decision: 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'REVOKED',
  ): Promise<RegularVisitorAccessDto> {
    const access = await this.expireIfDue(await this.requireAccess(accessId));
    const isAdmin = await this.isAdmin(user, access.societyId);
    if (!isAdmin) {
      const membership = await this.requireResident(user.id, access.societyId);
      if (membership.primaryUnitId !== access.unitId) {
        throw new ForbiddenException({
          message: 'Only the unit resident or society admin can decide',
          code: 'FORBIDDEN',
        });
      }
    }

    if (
      access.status === RegularAccessStatus.EXPIRED ||
      access.status === RegularAccessStatus.REVOKED
    ) {
      throw new BadRequestException({
        message: `Cannot change a ${access.status.toLowerCase()} regular access`,
        code: 'BAD_REQUEST',
      });
    }

    const updated = await this.prisma.regularVisitorAccess.update({
      where: { id: accessId },
      data: {
        status: RegularAccessStatus[decision],
        approvedByUserId:
          decision === 'APPROVED' || decision === 'REJECTED'
            ? user.id
            : access.approvedByUserId,
        approvedAt:
          decision === 'APPROVED' || decision === 'REJECTED'
            ? new Date()
            : access.approvedAt,
      },
      include: accessIncludes,
    });
    await this.audit(
      user.id,
      access.societyId,
      `regular_access.${decision.toLowerCase()}`,
      accessId,
    );
    return toRegularAccessDto(updated);
  }

  /**
   * Gate check-in against an approved regular grant.
   * Creates a REGULAR visitor visit instance — does not grant permanent access.
   */
  async checkIn(
    user: AuthenticatedUser,
    accessId: string,
  ): Promise<VisitorDto> {
    const access = await this.expireIfDue(await this.requireAccess(accessId));
    await this.authorization.assertCanGateSociety(user, access.societyId);

    if (access.status !== RegularAccessStatus.APPROVED) {
      throw new BadRequestException({
        message: 'Regular access must be approved before check-in',
        code: 'BAD_REQUEST',
      });
    }
    const now = new Date();
    if (now < access.validFrom || now > access.validTo) {
      throw new BadRequestException({
        message: 'Regular access is outside its validity period',
        code: 'BAD_REQUEST',
      });
    }
    if (!isWithinSchedule(access.schedule, now)) {
      throw new BadRequestException({
        message: 'Regular access is outside the allowed schedule window',
        code: 'BAD_REQUEST',
      });
    }

    const provider = await this.prisma.serviceProvider.findUnique({
      where: { id: access.serviceProviderId },
      select: { name: true, phone: true, isActive: true },
    });
    if (!provider?.isActive) {
      throw new BadRequestException({
        message: 'Service provider is not active',
        code: 'BAD_REQUEST',
      });
    }

    const visitor = await this.prisma.visitor.create({
      data: {
        societyId: access.societyId,
        buildingId: access.buildingId,
        unitId: access.unitId,
        visitorName: provider.name,
        visitorPhone: provider.phone,
        purpose: access.purpose?.trim() || 'Regular visitor',
        expectedAt: now,
        entryType: VisitorEntryType.WALK_IN,
        visitorClass: VisitorClass.REGULAR,
        regularAccessId: access.id,
        status: VisitorStatus.CHECKED_IN,
        checkedInAt: now,
        createdByUserId: user.id,
        decisionByUserId: access.approvedByUserId ?? user.id,
        decisionAt: access.approvedAt ?? now,
      },
      include: visitorIncludes,
    });

    await this.audit(
      user.id,
      access.societyId,
      'regular_access.check_in',
      access.id,
      { visitorId: visitor.id },
    );
    return toVisitorDto(visitor);
  }

  private async requireAccess(accessId: string) {
    const access = await this.prisma.regularVisitorAccess.findUnique({
      where: { id: accessId },
      include: accessIncludes,
    });
    if (!access) {
      throw new NotFoundException({
        message: 'Regular visitor access not found',
        code: 'NOT_FOUND',
      });
    }
    return access;
  }

  private async assertCanViewAccess(
    user: AuthenticatedUser,
    access: { societyId: string; unitId: string },
  ): Promise<void> {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) {
      await this.authorization.ensureSocietyExists(access.societyId);
      return;
    }
    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId: access.societyId,
        status: MembershipStatus.ACTIVE,
      },
      select: { role: true, primaryUnitId: true },
    });
    if (!membership) {
      throw new NotFoundException({
        message: 'Regular visitor access not found',
        code: 'NOT_FOUND',
      });
    }
    if (
      membership.role === MembershipRole.SOCIETY_ADMIN ||
      membership.role === MembershipRole.SECURITY_GUARD
    ) {
      return;
    }
    if (membership.primaryUnitId === access.unitId) return;
    throw new NotFoundException({
      message: 'Regular visitor access not found',
      code: 'NOT_FOUND',
    });
  }

  private async requireResident(userId: string, societyId: string) {
    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId,
        societyId,
        status: MembershipStatus.ACTIVE,
        role: MembershipRole.RESIDENT_USER,
      },
      select: { id: true, primaryUnitId: true, role: true },
    });
    if (!membership) {
      throw new ForbiddenException({
        message: 'Active resident membership is required',
        code: 'FORBIDDEN',
      });
    }
    return membership;
  }

  private async isAdmin(
    user: AuthenticatedUser,
    societyId: string,
    membershipRole?: MembershipRole,
  ): Promise<boolean> {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) return true;
    if (membershipRole === MembershipRole.SOCIETY_ADMIN) return true;
    const admin = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId,
        status: MembershipStatus.ACTIVE,
        role: MembershipRole.SOCIETY_ADMIN,
      },
      select: { id: true },
    });
    return Boolean(admin);
  }

  private async expireIfDue<
    T extends {
      id: string;
      status: RegularAccessStatus;
      validTo: Date;
      societyId: string;
    },
  >(access: T): Promise<T> {
    if (
      (access.status === RegularAccessStatus.PENDING ||
        access.status === RegularAccessStatus.APPROVED) &&
      access.validTo.getTime() < Date.now()
    ) {
      await this.prisma.regularVisitorAccess.updateMany({
        where: {
          id: access.id,
          status: access.status,
        },
        data: { status: RegularAccessStatus.EXPIRED },
      });
      const updated = await this.prisma.regularVisitorAccess.findUnique({
        where: { id: access.id },
        include: accessIncludes,
      });
      return (updated ?? access) as unknown as T;
    }
    return access;
  }

  private async expireDueForSociety(societyId: string): Promise<void> {
    await this.prisma.regularVisitorAccess.updateMany({
      where: {
        societyId,
        status: {
          in: [RegularAccessStatus.PENDING, RegularAccessStatus.APPROVED],
        },
        validTo: { lt: new Date() },
      },
      data: { status: RegularAccessStatus.EXPIRED },
    });
  }

  private async audit(
    actorUserId: string,
    societyId: string,
    action: string,
    entityId: string,
    metadata?: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        societyId,
        actorUserId,
        action,
        entityType: 'regular_visitor_access',
        entityId,
        metadata,
      },
    });
  }
}

function optionalTrim(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateSchedule(schedule: ScheduleWindow[]): ScheduleWindow[] {
  return schedule.map((window, index) => {
    if (window.startTime >= window.endTime) {
      throw new BadRequestException({
        message: `schedule[${index}] endTime must be after startTime`,
        code: 'BAD_REQUEST',
      });
    }
    return {
      daysOfWeek: [...new Set(window.daysOfWeek)].sort((a, b) => a - b),
      startTime: window.startTime,
      endTime: window.endTime,
    };
  });
}

function isWithinSchedule(scheduleJson: unknown, now: Date): boolean {
  const schedule = Array.isArray(scheduleJson)
    ? (scheduleJson as ScheduleWindow[])
    : [];
  if (schedule.length === 0) return true;
  const day = now.getDay();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const current = `${hh}:${mm}`;
  return schedule.some(
    (window) =>
      window.daysOfWeek.includes(day) &&
      current >= window.startTime &&
      current <= window.endTime,
  );
}
