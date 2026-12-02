/**
 * Server-authoritative gate for Security Guard invite / activate / reissue.
 * Missing or explicit false keeps the workflow disabled. Only the string
 * "true" enables it. Invalid values throw so configuration fails closed.
 */
export function securityGuardInvitationsEnabled(
  raw: unknown = process.env.SECURITY_GUARD_INVITATIONS_ENABLED,
): boolean {
  if (raw === undefined || raw === null || raw === '') {
    return false;
  }
  if (typeof raw !== 'string') {
    throw new Error(
      'SECURITY_GUARD_INVITATIONS_ENABLED must be true or false',
    );
  }
  const value = raw.trim();
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new Error('SECURITY_GUARD_INVITATIONS_ENABLED must be true or false');
}
