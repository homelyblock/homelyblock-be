import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import { normalizeIndianPhone } from '../common/indian-phone.js';
import {
  IdentityDocumentOwnerType,
  IdentityDocumentType,
  MembershipRole,
  MembershipStatus,
  PlatformRole,
  Prisma,
  VerificationStatus,
} from '../generated/prisma/client.js';
import { IdentityDocumentsService } from '../identity-documents/identity-documents.service.js';
import type { IdentityDocumentDto } from '../identity-documents/identity-documents.mapper.js';
import type { UploadedIdentityFile } from '../identity-documents/identity-documents.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateGuardProfileDto } from './dto/update-guard-profile.dto.js';
import {
  toSecurityGuardProfileDto,
  type SecurityGuardProfileDto,
} from './security-guards.mapper.js';

@Injectable()
export class SecurityGuardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    private readonly identityDocuments: IdentityDocumentsService,
  ) {}

  async getByMembership(
    user: AuthenticatedUser,
    societyId: string,
    membershipId: string,
  ): Promise<SecurityGuardProfileDto> {
    const membership = await this.requireGuardMembership(
      societyId,
      membershipId,
    );
    const isAdmin = await this.isAdmin(user, societyId);
    const isSelf = membership.userId === user.id;
    if (!isAdmin && !isSelf) {
      throw new ForbiddenException({
        message: 'You cannot view this security guard profile',
        code: 'FORBIDDEN',
      });
    }

    const profile = await this.ensureProfile(membership.id, societyId);
    return toSecurityGuardProfileDto(profile, {
      sensitivity: isAdmin ? 'full' : 'operational',
    });
  }

  async updateByMembership(
    user: AuthenticatedUser,
    societyId: string,
    membershipId: string,
    dto: UpdateGuardProfileDto,
  ): Promise<SecurityGuardProfileDto> {
    await this.authorization.assertCanAdministerSociety(user, societyId);
    const membership = await this.requireGuardMembership(
      societyId,
      membershipId,
    );
    const existing = await this.ensureProfile(membership.id, societyId);

    const verificationTouched = dto.verificationStatus !== undefined;
    const updated = await this.prisma.securityGuardProfile.update({
      where: { id: existing.id },
      data: {
        ...(dto.employeeId !== undefined
          ? { employeeId: optionalTrim(dto.employeeId) }
          : {}),
        ...(dto.employer !== undefined
          ? { employer: optionalTrim(dto.employer) }
          : {}),
        ...(dto.joiningDate !== undefined
          ? {
              joiningDate: dto.joiningDate
                ? new Date(`${dto.joiningDate}T00:00:00.000Z`)
                : null,
            }
          : {}),
        ...(dto.shiftAssignment !== undefined
          ? { shiftAssignment: optionalTrim(dto.shiftAssignment) }
          : {}),
        ...(dto.employmentStatus !== undefined
          ? { employmentStatus: dto.employmentStatus }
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
          ? {
              emergencyContactPhone: optionalPhone(dto.emergencyContactPhone),
            }
          : {}),
        ...(verificationTouched
          ? {
              verificationStatus: dto.verificationStatus!,
              verifiedAt:
                dto.verificationStatus === VerificationStatus.VERIFIED
                  ? new Date()
                  : null,
              verifiedByUserId:
                dto.verificationStatus === VerificationStatus.VERIFIED
                  ? user.id
                  : null,
            }
          : {}),
      },
    });
    await this.audit(
      user.id,
      societyId,
      'security_guard_profile.update',
      updated.id,
    );
    return toSecurityGuardProfileDto(updated);
  }

  async listIdentityDocuments(
    user: AuthenticatedUser,
    societyId: string,
    membershipId: string,
  ): Promise<IdentityDocumentDto[]> {
    await this.authorization.assertCanAdministerSociety(user, societyId);
    const membership = await this.requireGuardMembership(
      societyId,
      membershipId,
    );
    const profile = await this.ensureProfile(membership.id, societyId);
    return this.identityDocuments.listForOwner(
      user,
      IdentityDocumentOwnerType.SECURITY_GUARD,
      profile.id,
      societyId,
    );
  }

  async uploadIdentityDocument(
    user: AuthenticatedUser,
    societyId: string,
    membershipId: string,
    file: UploadedIdentityFile,
    documentType: IdentityDocumentType,
    consent: boolean,
    displayLastFour?: string | null,
    documentSide?: string | null,
  ): Promise<IdentityDocumentDto> {
    await this.authorization.assertCanAdministerSociety(user, societyId);
    const membership = await this.requireGuardMembership(
      societyId,
      membershipId,
    );
    const profile = await this.ensureProfile(membership.id, societyId);
    return this.identityDocuments.upload(
      user,
      IdentityDocumentOwnerType.SECURITY_GUARD,
      profile.id,
      societyId,
      file,
      documentType,
      consent,
      displayLastFour,
      documentSide,
    );
  }

  private async ensureProfile(membershipId: string, societyId: string) {
    const existing = await this.prisma.securityGuardProfile.findUnique({
      where: { membershipId },
    });
    if (existing) return existing;
    return this.prisma.securityGuardProfile.create({
      data: {
        membershipId,
        societyId,
      },
    });
  }

  private async requireGuardMembership(societyId: string, membershipId: string) {
    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        id: membershipId,
        societyId,
        role: MembershipRole.SECURITY_GUARD,
        status: { in: [MembershipStatus.ACTIVE, MembershipStatus.INVITED, MembershipStatus.SUSPENDED] },
      },
      select: { id: true, userId: true, societyId: true, role: true },
    });
    if (!membership) {
      throw new NotFoundException({
        message: 'Security guard membership not found',
        code: 'NOT_FOUND',
      });
    }
    return membership;
  }

  private async isAdmin(
    user: AuthenticatedUser,
    societyId: string,
  ): Promise<boolean> {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) return true;
    try {
      await this.authorization.assertCanAdministerSociety(user, societyId);
      return true;
    } catch {
      return false;
    }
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
        entityType: 'security_guard_profile',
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

function optionalPhone(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? normalizeIndianPhone(trimmed) : null;
}
