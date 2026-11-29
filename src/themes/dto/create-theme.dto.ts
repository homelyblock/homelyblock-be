import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ThemeColorsDto } from './theme-colors.dto.js';

export class CreateThemeDto {
  @ApiProperty({ example: 'Cloud Sky' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ example: 'Soft sky blues with cool ivory surfaces.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ type: ThemeColorsDto })
  @ValidateNested()
  @Type(() => ThemeColorsDto)
  colors!: ThemeColorsDto;
}
