/**
 * Structured theme color tokens mapped to frontend `--theme-*` CSS variables.
 * Values must be #RRGGBB (or #RGB expanded). No arbitrary CSS.
 */

export const THEME_COLOR_KEYS = [
  'primary',
  'primaryHover',
  'primaryLight',
  'primaryForeground',
  'accentStrong',
  'background',
  'surface',
  'surfaceMuted',
  'tableHeader',
  'text',
  'textSecondary',
  'border',
  'sidebar',
  'sidebarForeground',
  'sidebarAccent',
  'sidebarAccentForeground',
  'topNav',
  'topNavText',
  'inputBackground',
  'inputBorder',
  'focusRing',
  'success',
  'warning',
  'danger',
  'info',
] as const;

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export type ThemeColors = Record<ThemeColorKey, string>;

const HEX_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

export const EVERGREEN_IVORY_COLORS: ThemeColors = {
  primary: '#244c3a',
  primaryHover: '#1b3c2c',
  primaryLight: '#dce8de',
  primaryForeground: '#ffffff',
  accentStrong: '#37634e',
  background: '#f7f6f0',
  surface: '#ffffff',
  surfaceMuted: '#f0f1ec',
  tableHeader: '#f0f1ec',
  text: '#303b35',
  textSecondary: '#5c675e',
  border: '#e5e7e1',
  sidebar: '#ffffff',
  sidebarForeground: '#303b35',
  sidebarAccent: '#dce8de',
  sidebarAccentForeground: '#244c3a',
  topNav: '#ffffff',
  topNavText: '#303b35',
  inputBackground: '#ffffff',
  inputBorder: '#e5e7e1',
  focusRing: '#244c3a',
  success: '#1f6b3a',
  warning: '#8a5a12',
  danger: '#9f2d2d',
  info: '#3d5563',
};

export function normalizeHex(value: string): string {
  const trimmed = value.trim();
  if (!HEX_RE.test(trimmed)) {
    throw new Error(`Invalid hex color: ${value}`);
  }
  if (trimmed.length === 4) {
    const r = trimmed[1]!;
    const g = trimmed[2]!;
    const b = trimmed[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function parseThemeColors(raw: unknown): ThemeColors {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Theme colors must be an object');
  }
  const source = raw as Record<string, unknown>;
  const result = {} as ThemeColors;
  for (const key of THEME_COLOR_KEYS) {
    const value = source[key];
    if (typeof value !== 'string') {
      throw new Error(`Missing or invalid color: ${key}`);
    }
    result[key] = normalizeHex(value);
  }
  const extras = Object.keys(source).filter(
    (key) => !THEME_COLOR_KEYS.includes(key as ThemeColorKey),
  );
  if (extras.length > 0) {
    throw new Error(`Unknown color keys: ${extras.join(', ')}`);
  }
  return result;
}

export type ContrastWarning = {
  pair: string;
  foreground: string;
  background: string;
  ratio: number;
  minimum: number;
  severity: 'warning' | 'critical';
};

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex).slice(1);
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const CONTRAST_PAIRS: Array<{
  pair: string;
  foreground: ThemeColorKey;
  background: ThemeColorKey;
  minimum: number;
  criticalBelow: number;
}> = [
  {
    pair: 'Primary button text',
    foreground: 'primaryForeground',
    background: 'primary',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Body text on background',
    foreground: 'text',
    background: 'background',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Body text on surface',
    foreground: 'text',
    background: 'surface',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Secondary text on surface',
    foreground: 'textSecondary',
    background: 'surface',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Sidebar text',
    foreground: 'sidebarForeground',
    background: 'sidebar',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Sidebar active text',
    foreground: 'sidebarAccentForeground',
    background: 'sidebarAccent',
    minimum: 4.5,
    criticalBelow: 3,
  },
  {
    pair: 'Top nav text',
    foreground: 'topNavText',
    background: 'topNav',
    minimum: 4.5,
    criticalBelow: 3,
  },
];

export function evaluateContrast(colors: ThemeColors): ContrastWarning[] {
  const warnings: ContrastWarning[] = [];
  for (const check of CONTRAST_PAIRS) {
    const ratio = contrastRatio(colors[check.foreground], colors[check.background]);
    if (ratio + 1e-6 < check.minimum) {
      warnings.push({
        pair: check.pair,
        foreground: colors[check.foreground],
        background: colors[check.background],
        ratio: Math.round(ratio * 100) / 100,
        minimum: check.minimum,
        severity: ratio < check.criticalBelow ? 'critical' : 'warning',
      });
    }
  }
  return warnings;
}

/** CSS custom property names for each token (light / brand layer). */
export const THEME_CSS_VAR_MAP: Record<ThemeColorKey, string> = {
  primary: '--theme-primary',
  primaryHover: '--theme-primary-hover',
  primaryLight: '--theme-sage',
  primaryForeground: '--theme-primary-foreground',
  accentStrong: '--theme-accent-strong',
  background: '--theme-bg',
  surface: '--theme-surface',
  surfaceMuted: '--theme-surface-muted',
  tableHeader: '--theme-table-header',
  text: '--theme-text',
  textSecondary: '--theme-text-secondary',
  border: '--theme-border',
  sidebar: '--theme-sidebar',
  sidebarForeground: '--theme-sidebar-foreground',
  sidebarAccent: '--theme-sidebar-accent',
  sidebarAccentForeground: '--theme-sidebar-accent-foreground',
  topNav: '--theme-top-nav',
  topNavText: '--theme-top-nav-text',
  inputBackground: '--theme-input-background',
  inputBorder: '--theme-input-border',
  focusRing: '--theme-focus-ring',
  success: '--theme-success',
  warning: '--theme-warning',
  danger: '--theme-danger',
  info: '--theme-info',
};
