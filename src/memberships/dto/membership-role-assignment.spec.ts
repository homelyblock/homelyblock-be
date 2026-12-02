import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { MembershipRole } from '../../generated/prisma/client.js';
import { CreateMembershipDto } from './create-membership.dto.js';
import { UpdateMembershipDto } from './update-membership.dto.js';

describe('membership role assignment DTOs', () => {
  const userId = '22222222-2222-4222-8222-222222222222';

  it('accepts admin, resident, and security guard create roles', async () => {
    for (const role of [
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.RESIDENT_USER,
      MembershipRole.SECURITY_GUARD,
    ]) {
      const dto = plainToInstance(CreateMembershipDto, { userId, role });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    }
  });

  it('rejects SECURITY_GUARD on update role field', async () => {
    const updateErrors = await validate(
      plainToInstance(UpdateMembershipDto, {
        role: MembershipRole.SECURITY_GUARD,
      }),
    );
    expect(updateErrors.length).toBeGreaterThan(0);
    expect(updateErrors.some((error) => error.property === 'role')).toBe(true);
  });

  it('accepts admin and resident on update role field', async () => {
    for (const role of [
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.RESIDENT_USER,
    ]) {
      const errors = await validate(
        plainToInstance(UpdateMembershipDto, { role }),
      );
      expect(errors).toHaveLength(0);
    }
  });
});
