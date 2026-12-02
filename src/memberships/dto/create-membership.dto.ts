import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';

import {
  MembershipRole,
  MembershipStatus,
} from '../../generated/prisma/client.js';

export class CreateMembershipDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({
    enum: [
      MembershipRole.SOCIETY_ADMIN,
      MembershipRole.RESIDENT_USER,
      MembershipRole.SECURITY_GUARD,
    ],
    description:
      'Admin-invitable society roles (admin, resident, or security guard). Security guards must not include primaryUnitId. Platform roles are never assignable here.',
  })
  @IsIn([
    MembershipRole.SOCIETY_ADMIN,
    MembershipRole.RESIDENT_USER,
    MembershipRole.SECURITY_GUARD,
  ])
  role!: MembershipRole;

  @ApiPropertyOptional({
    enum: [MembershipStatus.INVITED],
    default: MembershipStatus.INVITED,
    description:
      'Only INVITED is accepted. Activate the membership with a later update.',
  })
  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional primary unit in this society. Not allowed for SECURITY_GUARD.',
  })
  @IsOptional()
  @IsUUID()
  primaryUnitId?: string;
}
