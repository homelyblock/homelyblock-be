import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  EVERGREEN_IVORY_COLORS,
  evaluateContrast,
  normalizeHex,
  parseThemeColors,
} from './theme-colors.js';

describe('theme-colors', () => {
  it('normalizes 3-digit hex to lowercase 6-digit', () => {
    expect(normalizeHex('#AbC')).toBe('#aabbcc');
  });

  it('rejects invalid hex', () => {
    expect(() => normalizeHex('244c3a')).toThrow(/Invalid hex/);
    expect(() => normalizeHex('#gg0000')).toThrow(/Invalid hex/);
  });

  it('parses a complete color map and rejects extras', () => {
    const parsed = parseThemeColors(EVERGREEN_IVORY_COLORS);
    expect(parsed.primary).toBe('#244c3a');
    expect(() =>
      parseThemeColors({ ...EVERGREEN_IVORY_COLORS, extra: '#000000' }),
    ).toThrow(/Unknown color keys/);
  });

  it('rejects missing keys', () => {
    const { primary: _primary, ...rest } = EVERGREEN_IVORY_COLORS;
    expect(() => parseThemeColors(rest)).toThrow(/Missing or invalid color/);
  });

  it('computes contrast for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
  });

  it('flags weak secondary text contrast as a warning', () => {
    const weak = {
      ...EVERGREEN_IVORY_COLORS,
      textSecondary: '#c8c8c8',
      surface: '#ffffff',
    };
    const warnings = evaluateContrast(weak);
    expect(warnings.some((w) => w.pair.includes('Secondary text'))).toBe(true);
  });

  it('accepts evergreen ivory without critical contrast failures', () => {
    const warnings = evaluateContrast(EVERGREEN_IVORY_COLORS);
    expect(warnings.every((w) => w.severity !== 'critical')).toBe(true);
  });
});
