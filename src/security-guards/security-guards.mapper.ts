import type {
  EmploymentStatus,
  SecurityGuardProfile,
  VerificationStatus,
} from '../generated/prisma/client.js';

export type SecurityGuardProfileDto = {
  id: string;
  membershipId: string;
  societyId: string;
  employeeId: string | null;
  employer: string | null;
  joiningDate: string | null;
  shiftAssignment: string | null;
  employmentStatus: EmploymentStatus;
  photoStorageKey: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  verifiedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toSecurityGuardProfileDto(
  profile: SecurityGuardProfile,
  options?: { sensitivity?: 'full' | 'operational' },
): SecurityGuardProfileDto {
  const sensitivity = options?.sensitivity ?? 'full';
  return {
    id: profile.id,
    membershipId: profile.membershipId,
    societyId: profile.societyId,
    employeeId: profile.employeeId,
    employer: profile.employer,
    joiningDate: profile.joiningDate
      ? profile.joiningDate.toISOString().slice(0, 10)
      : null,
    shiftAssignment: profile.shiftAssignment,
    employmentStatus: profile.employmentStatus,
    photoStorageKey: profile.photoStorageKey,
    currentAddress: sensitivity === 'full' ? profile.currentAddress : null,
    permanentAddress: sensitivity === 'full' ? profile.permanentAddress : null,
    emergencyContactName:
      sensitivity === 'full' ? profile.emergencyContactName : null,
    emergencyContactPhone:
      sensitivity === 'full' ? profile.emergencyContactPhone : null,
    verificationStatus: profile.verificationStatus,
    verifiedAt: profile.verifiedAt?.toISOString() ?? null,
    verifiedByUserId: profile.verifiedByUserId,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}
