import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

const HEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

/** Nested color payload for create/update. Each field is required. */
export class ThemeColorsDto {
  @ApiProperty({ example: '#244c3a' })
  @IsString()
  @Matches(HEX)
  primary!: string;

  @ApiProperty({ example: '#1b3c2c' })
  @IsString()
  @Matches(HEX)
  primaryHover!: string;

  @ApiProperty({ example: '#dce8de' })
  @IsString()
  @Matches(HEX)
  primaryLight!: string;

  @ApiProperty({ example: '#ffffff' })
  @IsString()
  @Matches(HEX)
  primaryForeground!: string;

  @ApiProperty({ example: '#37634e' })
  @IsString()
  @Matches(HEX)
  accentStrong!: string;

  @ApiProperty({ example: '#f7f6f0' })
  @IsString()
  @Matches(HEX)
  background!: string;

  @ApiProperty({ example: '#ffffff' })
  @IsString()
  @Matches(HEX)
  surface!: string;

  @ApiProperty({ example: '#f0f1ec' })
  @IsString()
  @Matches(HEX)
  surfaceMuted!: string;

  @ApiProperty({ example: '#f0f1ec' })
  @IsString()
  @Matches(HEX)
  tableHeader!: string;

  @ApiProperty({ example: '#303b35' })
  @IsString()
  @Matches(HEX)
  text!: string;

  @ApiProperty({ example: '#5c675e' })
  @IsString()
  @Matches(HEX)
  textSecondary!: string;

  @ApiProperty({ example: '#e5e7e1' })
  @IsString()
  @Matches(HEX)
  border!: string;

  @ApiProperty({ example: '#ffffff' })
  @IsString()
  @Matches(HEX)
  sidebar!: string;

  @ApiProperty({ example: '#303b35' })
  @IsString()
  @Matches(HEX)
  sidebarForeground!: string;

  @ApiProperty({ example: '#dce8de' })
  @IsString()
  @Matches(HEX)
  sidebarAccent!: string;

  @ApiProperty({ example: '#244c3a' })
  @IsString()
  @Matches(HEX)
  sidebarAccentForeground!: string;

  @ApiProperty({ example: '#ffffff' })
  @IsString()
  @Matches(HEX)
  topNav!: string;

  @ApiProperty({ example: '#303b35' })
  @IsString()
  @Matches(HEX)
  topNavText!: string;

  @ApiProperty({ example: '#ffffff' })
  @IsString()
  @Matches(HEX)
  inputBackground!: string;

  @ApiProperty({ example: '#e5e7e1' })
  @IsString()
  @Matches(HEX)
  inputBorder!: string;

  @ApiProperty({ example: '#244c3a' })
  @IsString()
  @Matches(HEX)
  focusRing!: string;

  @ApiProperty({ example: '#1f6b3a' })
  @IsString()
  @Matches(HEX)
  success!: string;

  @ApiProperty({ example: '#8a5a12' })
  @IsString()
  @Matches(HEX)
  warning!: string;

  @ApiProperty({ example: '#9f2d2d' })
  @IsString()
  @Matches(HEX)
  danger!: string;

  @ApiProperty({ example: '#3d5563' })
  @IsString()
  @Matches(HEX)
  info!: string;
}
