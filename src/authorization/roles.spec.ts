import { describe, expect, it } from 'vitest';
import { MembershipRole } from '../generated/prisma/client.js';
import {
  ADMIN_INVITABLE_MEMBERSHIP_ROLES,
  ASSIGNABLE_MEMBERSHIP_ROLES,
  SOCIETY_COMMUNITY_ROLES,
  SOCIETY_GATE_ROLES,
  SOCIETY_ROLES,
  SOCIETY_WORKSPACE_ROLES,
  isAdminInvitableMembershipRole,
  isAssignableMembershipRole,
  membershipRequiresNullPrimaryUnit,
} from './roles.js';

describe('society membership roles', () => {
  it('recognizes SECURITY_GUARD as a society role', () => {
    expect(SOCIETY_ROLES).toContain(MembershipRole.SECURITY_GUARD);
    expect(SOCIETY_ROLES).toEqual(
      expect.arrayContaining([
        MembershipRole.SOCIETY_ADMIN,
        MembershipRole.RESIDENT_USER,
        MembershipRole.SECURITY_GUARD,
      ]),
    );
  });

  it('separates workspace, community, and gate role sets', () => {
    expect(SOCIETY_WORKSPACE_ROLES).toContain(MembershipRole.SECURITY_GUARD);
    expect(SOCIETY_COMMUNITY_ROLES).not.toContain(
      MembershipRole.SECURITY_GUARD,
    );
    expect(SOCIETY_GATE_ROLES).toEqual([
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.SECURITY_GUARD,
    ]);
  });

  it('keeps SECURITY_GUARD out of ordinary assignable roles but admin-invitable', () => {
    expect(ASSIGNABLE_MEMBERSHIP_ROLES).toEqual([
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.RESIDENT_USER,
    ]);
    expect(isAssignableMembershipRole(MembershipRole.SECURITY_GUARD)).toBe(
      false,
    );
    expect(isAssignableMembershipRole(MembershipRole.SOCIETY_ADMIN)).toBe(true);
    expect(isAssignableMembershipRole(MembershipRole.RESIDENT_USER)).toBe(true);

    expect(ADMIN_INVITABLE_MEMBERSHIP_ROLES).toEqual([
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.RESIDENT_USER,
      MembershipRole.SECURITY_GUARD,
    ]);
    expect(isAdminInvitableMembershipRole(MembershipRole.SECURITY_GUARD)).toBe(
      true,
    );
    expect(isAdminInvitableMembershipRole(MembershipRole.SOCIETY_ADMIN)).toBe(
      true,
    );
  });

  it('requires a null primary unit for security guards only', () => {
    expect(
      membershipRequiresNullPrimaryUnit(MembershipRole.SECURITY_GUARD),
    ).toBe(true);
    expect(
      membershipRequiresNullPrimaryUnit(MembershipRole.RESIDENT_USER),
    ).toBe(false);
    expect(
      membershipRequiresNullPrimaryUnit(MembershipRole.SOCIETY_ADMIN),
    ).toBe(false);
  });
});
