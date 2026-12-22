import type { SiteSettings } from '@agendamento/booking-core';

export type ThemeMode = 'light' | 'dark';

export interface ThemeConfig {
  companyName: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  foregroundColor: string;
  accentColor: string;
  logoUrl: string | null;
  themeMode: ThemeMode;
}

export interface DesignTokens {
  primary: string;
  'primary-foreground': string;
  secondary: string;
  'secondary-foreground': string;
  background: string;
  foreground: string;
  surface: string;
  'surface-foreground': string;
  muted: string;
  'muted-foreground': string;
  accent: string;
  'accent-foreground': string;
  border: string;
  input: string;
  ring: string;
  success: string;
  warning: string;
  destructive: string;
}

export const DEFAULT_LIGHT_THEME: ThemeConfig = {
  companyName: 'Minha Empresa',
  primaryColor: '#b45309',
  secondaryColor: '#1e293b',
  backgroundColor: '#fafafa',
  surfaceColor: '#ffffff',
  foregroundColor: '#171717',
  accentColor: '#d97706',
  logoUrl: null,
  themeMode: 'light',
};

export const DEFAULT_DARK_THEME: ThemeConfig = {
  companyName: 'Minha Empresa',
  primaryColor: '#f59e0b',
  secondaryColor: '#e2e8f0',
  backgroundColor: '#020617',
  surfaceColor: '#0f172a',
  foregroundColor: '#f8fafc',
  accentColor: '#fbbf24',
  logoUrl: null,
  themeMode: 'dark',
};

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Valida e normaliza cor hexadecimal (#RGB -> #RRGGBB). Rejeita CSS malicioso. */
export function sanitizeHexColor(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function isValidHexColor(input: unknown): boolean {
  return typeof input === 'string' && HEX_COLOR_RE.test(input.trim());
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHexColor(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/** Luminância relativa (WCAG 2.1). */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Razão de contraste WCAG entre duas cores hexadecimais (1 a 21). */
export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function pickReadableForeground(bgHex: string): string {
  return relativeLuminance(bgHex) > 0.45 ? '#171717' : '#ffffff';
}

export interface ContrastCheck {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
}

export function checkContrast(fgHex: string, bgHex: string): ContrastCheck {
  const ratio = getContrastRatio(fgHex, bgHex);
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
  };
}

/** Resolve ThemeConfig a partir de SiteSettings do Supabase com fallbacks seguros. */
export function resolveThemeConfig(site?: Partial<SiteSettings> | null): ThemeConfig {
  const mode: ThemeMode = site?.themeMode === 'dark' ? 'dark' : 'light';
  const base = mode === 'dark' ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME;
  if (!site) return base;

  return {
    companyName: site.companyName?.trim() || base.companyName,
    primaryColor: sanitizeHexColor(site.primaryColor, base.primaryColor),
    secondaryColor: sanitizeHexColor(site.secondaryColor, base.secondaryColor),
    backgroundColor: base.backgroundColor,
    surfaceColor: base.surfaceColor,
    foregroundColor: base.foregroundColor,
    accentColor: sanitizeHexColor(site.primaryColor, base.accentColor),
    logoUrl: site.logoUrl ?? null,
    themeMode: mode,
  };
}

/** Compatibilidade com assinatura anterior `resolvePublicTheme`. */
export type PublicTheme = ThemeConfig;
export const resolvePublicTheme = resolveThemeConfig;

/** Gera todos os Design Tokens semânticos a partir de um ThemeConfig. */
export function buildDesignTokens(theme: ThemeConfig): DesignTokens {
  const isDark = theme.themeMode === 'dark';
  return {
    primary: theme.primaryColor,
    'primary-foreground': pickReadableForeground(theme.primaryColor),
    secondary: theme.secondaryColor,
    'secondary-foreground': pickReadableForeground(theme.secondaryColor),
    background: theme.backgroundColor,
    foreground: theme.foregroundColor,
    surface: theme.surfaceColor,
    'surface-foreground': theme.foregroundColor,
    muted: isDark ? '#1e293b' : '#f5f5f5',
    'muted-foreground': isDark ? '#94a3b8' : '#737373',
    accent: theme.accentColor,
    'accent-foreground': pickReadableForeground(theme.accentColor),
    border: isDark ? '#1e293b' : '#e5e5e5',
    input: isDark ? '#334155' : '#d4d4d4',
    ring: theme.primaryColor,
    success: '#16a34a',
    warning: '#d97706',
    destructive: '#dc2626',
  };
}

/** Converte DesignTokens em mapa de CSS Variables (`--color-*`). */
export function themeToCssVariables(theme: ThemeConfig): Record<string, string> {
  const tokens = buildDesignTokens(theme);
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens)) {
    vars[`--color-${key}`] = value;
  }
  return vars;
}
