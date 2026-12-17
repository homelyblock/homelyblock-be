import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  AssociationStatus,
  IdentityDocumentOwnerType,
  IdentityDocumentType,
  MembershipRole,
  MembershipStatus,
  PlatformRole,
  Prisma,
  ProviderKind,
  UnitStatus,
  VerificationStatus,
} from '../generated/prisma/client.js';
import { normalizeIndianPhone } from '../common/indian-phone.js';
import { parseExplicitInstant } from '../common/instant.js';
import { IdentityDocumentsService } from '../identity-documents/identity-documents.service.js';
import type { IdentityDocumentDto } from '../identity-documents/identity-documents.mapper.js';
import type { UploadedIdentityFile } from '../identity-documents/identity-documents.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateServiceDto } from './dto/create-service.dto.js';
import type { CreateUnitAssociationDto } from './dto/create-unit-association.dto.js';
import type { ListServicesQueryDto } from './dto/list-services-query.dto.js';
import type { UpdateServiceDto } from './dto/update-service.dto.js';
import {
  toServiceProviderDto,
  toUnitAssociationDto,
  type ServiceProviderDto,
  type UnitAssociationDto,
} from './service-directory.mapper.js';

export type PaginatedServices = {
  items: ServiceProviderDto[];
  page: number;
  limit: number;
  total: number;
};

const associationIncludes = {
  unit: { select: { unitNumber: true } },
  building: { select: { code: true } },
} as const;

const providerIncludes = {
  unitAssociations: {
    include: associationIncludes,
    orderBy: { createdAt: 'desc' as const },
  },
};

@Injectable()
export class ServiceDirectoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    private readonly identityDocuments: IdentityDocumentsService,
  ) {}

  async list(
    user: AuthenticatedUser,
    societyId: string,
    query: ListServicesQueryDto,
  ): Promise<PaginatedServices> {
    const membership = await this.authorization.assertCanViewSociety(
      user,
      societyId,
    );
    if (membership?.role === MembershipRole.SECURITY_GUARD) {
      throw new ForbiddenException({
        message: 'Security guards cannot access the service directory',
        code: 'FORBIDDEN',
      });
    }
    const isAdmin = await this.isSocietyAdmin(user, societyId, membership?.role);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const where: Prisma.ServiceProviderWhereInput = {
      societyId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.providerKind ? { providerKind: query.providerKind } : {}),
      ...(query.verificationStatus
        ? { verificationStatus: query.verificationStatus }
        : {}),
      ...(query.q?.trim()
        ? {
            name: {
              contains: query.q.trim(),
              mode: 'insensitive',
            },
          }
        : {}),
    };

    if (isAdmin) {
      if (query.active !== undefined) {
        where.isActive = query.active;
      }
    } else {
      where.isActive = true;
      // Non-admins never see other households' staff. Without a primary unit,
      // only vendors + staff this user created are visible.
      const staffScope: Prisma.ServiceProviderWhereInput[] = [
        { createdByUserId: user.id },
      ];
      if (membership?.primaryUnitId) {
        staffScope.push({
          unitAssociations: {
            some: { unitId: membership.primaryUnitId },
          },
        });
      }
      where.OR = [
        { providerKind: ProviderKind.VENDOR },
        {
          providerKind: ProviderKind.HOUSEHOLD_STAFF,
          OR: staffScope,
        },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.serviceProvider.count({ where }),
      this.prisma.serviceProvider.findMany({
        where,
        include: providerIncludes,
        orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map((row) => toServiceProviderDto(row, { sensitivity: 'full' })),
      page,
      limit,
      total,
    };
  }

  async create(
    user: AuthenticatedUser,
    societyId: string,
    dto: CreateServiceDto,
  ): Promise<ServiceProviderDto> {
    const providerKind = dto.providerKind ?? ProviderKind.VENDOR;
    const membership = await this.resolveCreateAccess(
      user,
      societyId,
      providerKind,
    );

    const provider = await this.prisma.serviceProvider.create({
      data: {
        societyId,
        name: dto.name.trim(),
        category: dto.category,
        providerKind,
        description: optionalTrim(dto.description),
        contactPerson: optionalTrim(dto.contactPerson),
        phone: normalizePhone(dto.phone),
        whatsappNumber: optionalPhone(dto.whatsappNumber),
        address: optionalTrim(dto.address),
        currentAddress: optionalTrim(dto.currentAddress),
        permanentAddress: optionalTrim(dto.permanentAddress),
        emergencyContactName: optionalTrim(dto.emergencyContactName),
        emergencyContactPhone: optionalPhone(dto.emergencyContactPhone),
        employmentStartAt: optionalInstant(dto.employmentStartAt),
        employmentEndAt: optionalInstant(dto.employmentEndAt),
        isActive: true,
        createdByUserId: user.id,
      },
      include: providerIncludes,
    });

    if (
      providerKind === ProviderKind.HOUSEHOLD_STAFF &&
      membership?.role === MembershipRole.RESIDENT_USER &&
      membership.primaryUnitId
    ) {
      const unit = await this.prisma.unit.findFirst({
        where: { id: membership.primaryUnitId, societyId },
        select: { id: true, buildingId: true, status: true },
      });
      if (unit && unit.status === UnitStatus.ACTIVE) {
        await this.prisma.serviceProviderUnitAssociation.create({
          data: {
            serviceProviderId: provider.id,
            societyId,
            buildingId: unit.buildingId,
            unitId: unit.id,
            employmentStartAt:
              optionalInstant(dto.employmentStartAt) ?? new Date(),
            employmentEndAt: optionalInstant(dto.employmentEndAt),
            status: AssociationStatus.APPROVED,
            approvedByUserId: user.id,
            approvedAt: new Date(),
            createdByUserId: user.id,
          },
        });
      }
    }

    await this.audit(user.id, societyId, 'service_provider.create', provider.id, {
      providerKind,
    });
    const fresh = await this.requireProvider(provider.id);
    return toServiceProviderDto(fresh);
  }

  async get(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<ServiceProviderDto> {
    const provider = await this.requireProvider(serviceId);
    await this.assertCanViewProvider(user, provider);
    return toServiceProviderDto(provider, { sensitivity: 'full' });
  }

  async update(
    user: AuthenticatedUser,
    serviceId: string,
    dto: UpdateServiceDto,
  ): Promise<ServiceProviderDto> {
    const provider = await this.requireProvider(serviceId);
    await this.assertCanEditProvider(user, provider);

    if (
      dto.providerKind !== undefined &&
      dto.providerKind !== provider.providerKind &&
      !(await this.isSocietyAdmin(user, provider.societyId))
    ) {
      throw new ForbiddenException({
        message: 'Only society admins can change provider kind',
        code: 'FORBIDDEN',
      });
    }

    const updated = await this.prisma.serviceProvider.update({
      where: { id: serviceId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.providerKind !== undefined
          ? { providerKind: dto.providerKind }
          : {}),
        ...(dto.description !== undefined
          ? { description: optionalTrim(dto.description) }
          : {}),
        ...(dto.contactPerson !== undefined
          ? { contactPerson: optionalTrim(dto.contactPerson) }
          : {}),
        ...(dto.phone !== undefined ? { phone: normalizePhone(dto.phone) } : {}),
        ...(dto.whatsappNumber !== undefined
          ? { whatsappNumber: optionalPhone(dto.whatsappNumber) }
          : {}),
        ...(dto.address !== undefined
          ? { address: optionalTrim(dto.address) }
          : {}),
        ...(dto.currentAddress !== undefined
          ? { currentAddress: optionalTrim(dto.currentAddress) }
          : {}),
        ...(dto.permanentAddress !== undefined
          ? { permanentAddress: optionalTrim(dto.permanentAddress) }
          : {}),
        ...(dto.emergencyContactName !== undefined
          ? { emergencyContactName: optionalTrim(dto.emergencyContactName) }
          : {}),
        ...(dto.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: optionalPhone(dto.emergencyContactPhone) }
          : {}),
        ...(dto.employmentStartAt !== undefined
          ? { employmentStartAt: optionalInstant(dto.employmentStartAt) }
          : {}),
        ...(dto.employmentEndAt !== undefined
          ? { employmentEndAt: optionalInstant(dto.employmentEndAt) }
          : {}),
      },
      include: providerIncludes,
    });
    await this.audit(
      user.id,
      provider.societyId,
      'service_provider.update',
      serviceId,
    );
    return toServiceProviderDto(updated);
  }

  async deactivate(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<ServiceProviderDto> {
    return this.setActive(user, serviceId, false);
  }

  async activate(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<ServiceProviderDto> {
    return this.setActive(user, serviceId, true);
  }

  async verify(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<ServiceProviderDto> {
    const provider = await this.requireProvider(serviceId);
    await this.authorization.assertCanAdministerSociety(
      user,
      provider.societyId,
    );
    const updated = await this.prisma.serviceProvider.update({
      where: { id: serviceId },
      data: {
        verificationStatus: VerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        verifiedByUserId: user.id,
      },
      include: providerIncludes,
    });
    await this.audit(
      user.id,
      provider.societyId,
      'service_provider.verify',
      serviceId,
    );
    return toServiceProviderDto(updated);
  }

  async suspendVerification(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<ServiceProviderDto> {
    const provider = await this.requireProvider(serviceId);
    await this.authorization.assertCanAdministerSociety(
      user,
      provider.societyId,
    );
    const updated = await this.prisma.serviceProvider.update({
      where: { id: serviceId },
      data: {
        verificationStatus: VerificationStatus.SUSPENDED,
        verifiedAt: null,
        verifiedByUserId: null,
      },
      include: providerIncludes,
    });
    await this.audit(
      user.id,
      provider.societyId,
      'service_provider.suspend',
      serviceId,
    );
    return toServiceProviderDto(updated);
  }

  async createUnitAssociation(
    user: AuthenticatedUser,
    serviceId: string,
    dto: CreateUnitAssociationDto,
  ): Promise<UnitAssociationDto> {
    const provider = await this.requireProvider(serviceId);
    if (provider.providerKind !== ProviderKind.HOUSEHOLD_STAFF) {
      throw new BadRequestException({
        message: 'Unit associations are only for household staff',
        code: 'BAD_REQUEST',
      });
    }
    await this.assertCanEditProvider(user, provider);

    const unit = await this.prisma.unit.findFirst({
      where: { id: dto.unitId, societyId: provider.societyId },
      select: { id: true, buildingId: true, status: true },
    });
    if (!unit) {
      throw new BadRequestException({
        message: 'Unit was not found in this society',
        code: 'BAD_REQUEST',
      });
    }
    if (unit.status !== UnitStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Unit is not active',
        code: 'BAD_REQUEST',
      });
    }

    const isAdmin = await this.isSocietyAdmin(user, provider.societyId);
    if (!isAdmin) {
      const membership = await this.prisma.societyMembership.findFirst({
        where: {
          userId: user.id,
          societyId: provider.societyId,
          status: MembershipStatus.ACTIVE,
          role: MembershipRole.RESIDENT_USER,
        },
        select: { primaryUnitId: true },
      });
      if (!membership?.primaryUnitId || membership.primaryUnitId !== unit.id) {
        throw new ForbiddenException({
          message: 'Residents can only associate staff with their primary unit',
          code: 'FORBIDDEN',
        });
      }
    }

    try {
      const row = await this.prisma.serviceProviderUnitAssociation.create({
        data: {
          serviceProviderId: provider.id,
          societyId: provider.societyId,
          buildingId: unit.buildingId,
          unitId: unit.id,
          employmentStartAt: parseExplicitInstant(
            dto.employmentStartAt,
            'employmentStartAt',
          ),
          employmentEndAt: optionalInstant(dto.employmentEndAt),
          status: isAdmin
            ? AssociationStatus.APPROVED
            : AssociationStatus.PENDING,
          approvedByUserId: isAdmin ? user.id : null,
          approvedAt: isAdmin ? new Date() : null,
          createdByUserId: user.id,
        },
        include: associationIncludes,
      });
      await this.audit(
        user.id,
        provider.societyId,
        'service_provider_association.create',
        row.id,
        { serviceProviderId: provider.id, unitId: unit.id },
      );
      return toUnitAssociationDto(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          message: 'This provider is already associated with the unit',
          code: 'CONFLICT',
        });
      }
      throw error;
    }
  }

  async decideUnitAssociation(
    user: AuthenticatedUser,
    associationId: string,
    decision: 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'ENDED',
  ): Promise<UnitAssociationDto> {
    const row = await this.prisma.serviceProviderUnitAssociation.findUnique({
      where: { id: associationId },
      include: associationIncludes,
    });
    if (!row) {
      throw new NotFoundException({
        message: 'Unit association not found',
        code: 'NOT_FOUND',
      });
    }

    const isAdmin = await this.isSocietyAdmin(user, row.societyId);
    if (!isAdmin) {
      const membership = await this.prisma.societyMembership.findFirst({
        where: {
          userId: user.id,
          societyId: row.societyId,
          status: MembershipStatus.ACTIVE,
          role: MembershipRole.RESIDENT_USER,
          primaryUnitId: row.unitId,
        },
        select: { id: true },
      });
      if (!membership) {
        throw new ForbiddenException({
          message: 'Only the unit resident or society admin can decide',
          code: 'FORBIDDEN',
        });
      }
      if (decision === 'SUSPENDED' || decision === 'ENDED') {
        // residents may end/suspend their own flat association
      } else if (
        decision !== 'APPROVED' &&
        decision !== 'REJECTED'
      ) {
        throw new ForbiddenException({
          message: 'Invalid association decision',
          code: 'FORBIDDEN',
        });
      }
    }

    const updated = await this.prisma.serviceProviderUnitAssociation.update({
      where: { id: associationId },
      data: {
        status: AssociationStatus[decision],
        approvedByUserId:
          decision === 'APPROVED' || decision === 'REJECTED' ? user.id : row.approvedByUserId,
        approvedAt:
          decision === 'APPROVED' || decision === 'REJECTED'
            ? new Date()
            : row.approvedAt,
      },
      include: associationIncludes,
    });
    await this.audit(
      user.id,
      row.societyId,
      `service_provider_association.${decision.toLowerCase()}`,
      associationId,
    );
    return toUnitAssociationDto(updated);
  }

  async listIdentityDocuments(
    user: AuthenticatedUser,
    serviceId: string,
  ): Promise<IdentityDocumentDto[]> {
    const provider = await this.requireProvider(serviceId);
    return this.identityDocuments.listForOwner(
      user,
      IdentityDocumentOwnerType.SERVICE_PROVIDER,
      provider.id,
      provider.societyId,
    );
  }

  async uploadIdentityDocument(
    user: AuthenticatedUser,
    serviceId: string,
    file: UploadedIdentityFile,
    documentType: IdentityDocumentType,
    consent: boolean,
    displayLastFour?: string | null,
    documentSide?: string | null,
  ): Promise<IdentityDocumentDto> {
    const provider = await this.requireProvider(serviceId);
    return this.identityDocuments.upload(
      user,
      IdentityDocumentOwnerType.SERVICE_PROVIDER,
      provider.id,
      provider.societyId,
      file,
      documentType,
      consent,
      displayLastFour,
      documentSide,
    );
  }

  private async setActive(
    user: AuthenticatedUser,
    serviceId: string,
    isActive: boolean,
  ): Promise<ServiceProviderDto> {
    const provider = await this.requireProvider(serviceId);
    await this.authorization.assertCanAdministerSociety(
      user,
      provider.societyId,
    );
    const updated = await this.prisma.serviceProvider.update({
      where: { id: serviceId },
      data: { isActive },
      include: providerIncludes,
    });
    await this.audit(
      user.id,
      provider.societyId,
      isActive ? 'service_provider.activate' : 'service_provider.deactivate',
      serviceId,
    );
    return toServiceProviderDto(updated);
  }

  private async requireProvider(serviceId: string) {
    const provider = await this.prisma.serviceProvider.findUnique({
      where: { id: serviceId },
      include: providerIncludes,
    });
    if (!provider) {
      throw new NotFoundException({
        message: 'Service provider not found',
        code: 'NOT_FOUND',
      });
    }
    return provider;
  }

  private async resolveCreateAccess(
    user: AuthenticatedUser,
    societyId: string,
    providerKind: ProviderKind,
  ) {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) {
      await this.authorization.ensureSocietyExists(societyId);
      return null;
    }
    if (providerKind === ProviderKind.VENDOR) {
      await this.authorization.assertCanAdministerSociety(user, societyId);
      return null;
    }
    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId,
        status: MembershipStatus.ACTIVE,
        role: {
          in: [MembershipRole.SOCIETY_ADMIN, MembershipRole.RESIDENT_USER],
        },
      },
      select: {
        role: true,
        primaryUnitId: true,
      },
    });
    if (!membership) {
      throw new ForbiddenException({
        message: 'You do not have permission to create household staff',
        code: 'FORBIDDEN',
      });
    }
    if (
      membership.role === MembershipRole.RESIDENT_USER &&
      !membership.primaryUnitId
    ) {
      throw new BadRequestException({
        message: 'Active primary unit is required to create household staff',
        code: 'BAD_REQUEST',
      });
    }
    return membership;
  }

  private async assertCanViewProvider(
    user: AuthenticatedUser,
    provider: { societyId: string; isActive: boolean; providerKind: ProviderKind; createdByUserId: string; id: string },
  ): Promise<void> {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) {
      await this.authorization.ensureSocietyExists(provider.societyId);
      return;
    }

    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId: provider.societyId,
        status: MembershipStatus.ACTIVE,
      },
      select: { role: true, primaryUnitId: true },
    });
    if (!membership || membership.role === MembershipRole.SECURITY_GUARD) {
      throw new NotFoundException({
        message: 'Service provider not found',
        code: 'NOT_FOUND',
      });
    }
    if (membership.role === MembershipRole.SOCIETY_ADMIN) return;
    if (!provider.isActive) {
      throw new NotFoundException({
        message: 'Service provider not found',
        code: 'NOT_FOUND',
      });
    }
    if (provider.providerKind === ProviderKind.VENDOR) return;
    if (provider.createdByUserId === user.id) return;
    if (membership.primaryUnitId) {
      const linked = await this.prisma.serviceProviderUnitAssociation.findFirst({
        where: {
          serviceProviderId: provider.id,
          unitId: membership.primaryUnitId,
        },
        select: { id: true },
      });
      if (linked) return;
    }
    throw new NotFoundException({
      message: 'Service provider not found',
      code: 'NOT_FOUND',
    });
  }

  private async assertCanEditProvider(
    user: AuthenticatedUser,
    provider: {
      societyId: string;
      providerKind: ProviderKind;
      createdByUserId: string;
      id: string;
    },
  ): Promise<void> {
    if (await this.isSocietyAdmin(user, provider.societyId)) return;
    if (provider.providerKind !== ProviderKind.HOUSEHOLD_STAFF) {
      throw new ForbiddenException({
        message: 'Only society admins can edit vendors',
        code: 'FORBIDDEN',
      });
    }
    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId: provider.societyId,
        status: MembershipStatus.ACTIVE,
        role: MembershipRole.RESIDENT_USER,
      },
      select: { primaryUnitId: true },
    });
    if (!membership) {
      throw new ForbiddenException({
        message: 'You cannot edit this service provider',
        code: 'FORBIDDEN',
      });
    }
    if (provider.createdByUserId === user.id) return;
    if (membership.primaryUnitId) {
      const linked = await this.prisma.serviceProviderUnitAssociation.findFirst({
        where: {
          serviceProviderId: provider.id,
          unitId: membership.primaryUnitId,
          status: { in: [AssociationStatus.PENDING, AssociationStatus.APPROVED] },
        },
        select: { id: true },
      });
      if (linked) return;
    }
    throw new ForbiddenException({
      message: 'You cannot edit this service provider',
      code: 'FORBIDDEN',
    });
  }

  private async isSocietyAdmin(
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
        entityType: 'service_provider',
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

function normalizePhone(value: string): string {
  return normalizeIndianPhone(value);
}

function optionalPhone(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? normalizeIndianPhone(trimmed) : null;
}

function optionalInstant(value?: string | null): Date | null {
  if (value === undefined || value === null || value.trim() === '') return null;
  return parseExplicitInstant(value, 'employmentDate');
}
