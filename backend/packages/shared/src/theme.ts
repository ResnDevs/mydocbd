export const defaultThemeTokens = {
  colorPrimary: '#252B60',
  colorPrimaryDark: '#13122A',
  colorHeading: '#20275A',
  colorText: '#4F5177',
  colorMuted: '#6B7395',
  colorBlue: '#8CB9F3',
  colorMint: '#A6CCC1',
  colorPink: '#E6C3CC',
  colorYellow: '#EDD768',
  colorOrange: '#FF7A3D',
  colorSuccess: '#22C55E',
  colorDanger: '#EF4444',
  fontFamily: 'Inter',
  fontFamilyBn: 'Hind Siliguri',
} as const;

export type ThemeTokens = typeof defaultThemeTokens;

export function mergeTheme(overrides: Record<string, unknown>): ThemeTokens {
  return { ...defaultThemeTokens, ...overrides } as ThemeTokens;
}
