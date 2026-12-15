import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsUUID } from 'class-validator';

export class CreateUnitAssociationDto {
  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiProperty()
  @IsISO8601()
  employmentStartAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  employmentEndAt?: string;
}
