import { describe, expect, it } from 'vitest';
import { securityGuardInvitationsEnabled } from './security-guard-invitations.js';

describe('securityGuardInvitationsEnabled', () => {
  it('defaults to disabled when the variable is absent', () => {
    expect(securityGuardInvitationsEnabled(undefined)).toBe(false);
    expect(securityGuardInvitationsEnabled(null)).toBe(false);
    expect(securityGuardInvitationsEnabled('')).toBe(false);
  });

  it('treats explicit false as disabled', () => {
    expect(securityGuardInvitationsEnabled('false')).toBe(false);
    expect(securityGuardInvitationsEnabled(' false ')).toBe(false);
  });

  it('enables only for explicit true', () => {
    expect(securityGuardInvitationsEnabled('true')).toBe(true);
    expect(securityGuardInvitationsEnabled(' true ')).toBe(true);
  });

  it('fails closed on invalid values', () => {
    expect(() => securityGuardInvitationsEnabled('1')).toThrow(
      /SECURITY_GUARD_INVITATIONS_ENABLED/,
    );
    expect(() => securityGuardInvitationsEnabled('yes')).toThrow(
      /SECURITY_GUARD_INVITATIONS_ENABLED/,
    );
    expect(() => securityGuardInvitationsEnabled('TRUE')).toThrow(
      /SECURITY_GUARD_INVITATIONS_ENABLED/,
    );
  });
});
