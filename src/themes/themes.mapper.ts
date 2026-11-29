import type { PlatformTheme } from '../generated/prisma/client.js';
import {
  evaluateContrast,
  parseThemeColors,
  type ContrastWarning,
  type ThemeColors,
} from './theme-colors.js';

export type ThemeDto = {
  id: string;
  name: string;
  description: string | null;
  colors: ThemeColors;
  isSystem: boolean;
  isActive: boolean;
  contrastWarnings: ContrastWarning[];
  createdAt: string;
  updatedAt: string;
};

export type ActiveThemeDto = {
  id: string;
  name: string;
  colors: ThemeColors;
  updatedAt: string;
};

export function toThemeDto(
  theme: PlatformTheme,
  activeThemeId: string | null,
): ThemeDto {
  const colors = parseThemeColors(theme.colors);
  return {
    id: theme.id,
    name: theme.name,
    description: theme.description,
    colors,
    isSystem: theme.isSystem,
    isActive: activeThemeId === theme.id,
    contrastWarnings: evaluateContrast(colors),
    createdAt: theme.createdAt.toISOString(),
    updatedAt: theme.updatedAt.toISOString(),
  };
}

export function toActiveThemeDto(theme: PlatformTheme): ActiveThemeDto {
  return {
    id: theme.id,
    name: theme.name,
    colors: parseThemeColors(theme.colors),
    updatedAt: theme.updatedAt.toISOString(),
  };
}
