import { MembershipRole, PlatformRole } from '../generated/prisma/client.js';

/**
 * Single source of truth for HomelyBlock roles.
 * Values match Prisma enums — do not invent parallel strings.
 */
export { MembershipRole, PlatformRole };

export const PLATFORM_ROLES = [PlatformRole.PLATFORM_OWNER] as const;

/** Every society membership role recognized by the schema. */
export const SOCIETY_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.RESIDENT_USER,
  MembershipRole.SECURITY_GUARD,
] as const;

/**
 * Enter the society workspace shell (overview + role-scoped modules).
 * Does not imply billing, household, or admin directory access.
 */
export const SOCIETY_WORKSPACE_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.RESIDENT_USER,
  MembershipRole.SECURITY_GUARD,
] as const;

/**
 * Community modules: notices, billing, complaints, services, household semantics.
 * Security guards are intentionally excluded.
 */
export const SOCIETY_COMMUNITY_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.RESIDENT_USER,
] as const;

/**
 * Gate operations: society-wide visitor list, walk-in, check-in/out.
 * Does not include approve/reject (resident) or membership admin.
 */
export const SOCIETY_GATE_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.SECURITY_GUARD,
] as const;

/**
 * Ordinary Admin/Resident roles for membership edit conversion.
 * SECURITY_GUARD is intentionally excluded — invite/activate uses
 * ADMIN_INVITABLE_MEMBERSHIP_ROLES instead.
 */
export const ASSIGNABLE_MEMBERSHIP_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.RESIDENT_USER,
] as const;

/**
 * Roles an authorized society admin / platform owner may invite via
 * POST /societies/:id/members (and activate/reissue). Includes SECURITY_GUARD
 * without exposing guard conversion through ordinary role-edit paths.
 */
export const ADMIN_INVITABLE_MEMBERSHIP_ROLES = [
  MembershipRole.SOCIETY_ADMIN,
  MembershipRole.RESIDENT_USER,
  MembershipRole.SECURITY_GUARD,
] as const;

export type PlatformRoleName = (typeof PLATFORM_ROLES)[number];
export type SocietyRoleName = (typeof SOCIETY_ROLES)[number];
export type AssignableMembershipRole =
  (typeof ASSIGNABLE_MEMBERSHIP_ROLES)[number];
export type AdminInvitableMembershipRole =
  (typeof ADMIN_INVITABLE_MEMBERSHIP_ROLES)[number];

/** Active memberships only may authorize society-scoped actions. */
export const AUTHORIZED_MEMBERSHIP_STATUSES = ['ACTIVE'] as const;

/** Security guards must not be linked to a primary unit. */
export function membershipRequiresNullPrimaryUnit(
  role: MembershipRole,
): boolean {
  return role === MembershipRole.SECURITY_GUARD;
}

export function isAssignableMembershipRole(
  role: MembershipRole,
): role is AssignableMembershipRole {
  return (ASSIGNABLE_MEMBERSHIP_ROLES as readonly MembershipRole[]).includes(
    role,
  );
}

export function isAdminInvitableMembershipRole(
  role: MembershipRole,
): role is AdminInvitableMembershipRole {
  return (
    ADMIN_INVITABLE_MEMBERSHIP_ROLES as readonly MembershipRole[]
  ).includes(role);
}
