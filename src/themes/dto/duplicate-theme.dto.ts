import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class DuplicateThemeDto {
  @ApiPropertyOptional({
    description: 'Name for the copy. Defaults to "<original> (copy)".',
    example: 'Cloud Sky (copy)',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;
}
