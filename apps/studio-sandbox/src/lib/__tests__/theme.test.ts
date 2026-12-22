import { describe, it, expect } from 'vitest';
import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  buildDesignTokens,
  checkContrast,
  isValidHexColor,
  resolveThemeConfig,
  sanitizeHexColor,
  themeToCssVariables,
} from '../theme';

describe('Sistema de Temas e Design Tokens', () => {
  it('carrega o tema padrão claro quando não há configuração', () => {
    const theme = resolveThemeConfig(null);
    expect(theme).toEqual(DEFAULT_LIGHT_THEME);
  });

  it('carrega o tema padrão escuro quando themeMode é dark', () => {
    const theme = resolveThemeConfig({ themeMode: 'dark' });
    expect(theme).toEqual(DEFAULT_DARK_THEME);
  });

  it('carrega tema personalizado preservando cores válidas', () => {
    const theme = resolveThemeConfig({
      companyName: 'Barbearia Central',
      primaryColor: '#0f766e',
      secondaryColor: '#334155',
      themeMode: 'light',
    });
    expect(theme.companyName).toBe('Barbearia Central');
    expect(theme.primaryColor).toBe('#0f766e');
    expect(theme.secondaryColor).toBe('#334155');
  });

  it('rejeita CSS malicioso e valores inválidos usando fallback seguro', () => {
    expect(isValidHexColor('#b45309')).toBe(true);
    expect(isValidHexColor('#fff')).toBe(true);
    expect(isValidHexColor('red; background: url(javascript:alert(1))')).toBe(false);
    expect(isValidHexColor('expression(alert(1))')).toBe(false);

    const sanitized = sanitizeHexColor('rgb(0,0,0); } body { display:none', '#b45309');
    expect(sanitized).toBe('#b45309');

    const theme = resolveThemeConfig({
      primaryColor: 'javascript:alert(1)',
      secondaryColor: '<script>',
    });
    expect(theme.primaryColor).toBe(DEFAULT_LIGHT_THEME.primaryColor);
    expect(theme.secondaryColor).toBe(DEFAULT_LIGHT_THEME.secondaryColor);
  });

  it('calcula contraste WCAG AA corretamente', () => {
    const good = checkContrast('#ffffff', '#171717');
    expect(good.aaNormal).toBe(true);
    expect(good.ratio).toBeGreaterThanOrEqual(4.5);

    const bad = checkContrast('#ffffff', '#fde047');
    expect(bad.aaNormal).toBe(false);
  });

  it('gera todas as CSS Variables semânticas para SSR sem hydration mismatch', () => {
    const theme = resolveThemeConfig({ primaryColor: '#1d4ed8', themeMode: 'light' });
    const vars = themeToCssVariables(theme);
    const tokens = buildDesignTokens(theme);

    expect(vars['--color-primary']).toBe('#1d4ed8');
    expect(vars['--color-primary-foreground']).toBe(tokens['primary-foreground']);
    expect(vars['--color-background']).toBe(tokens.background);
    expect(vars['--color-surface']).toBe(tokens.surface);
    expect(vars['--color-success']).toBe('#16a34a');
    expect(vars['--color-destructive']).toBe('#dc2626');
  });

  it('mantém isolamento entre configurações de instalações distintas', () => {
    const clienteA = resolveThemeConfig({ companyName: 'Clínica A', primaryColor: '#047857' });
    const clienteB = resolveThemeConfig({ companyName: 'Estúdio B', primaryColor: '#be123c' });

    expect(themeToCssVariables(clienteA)['--color-primary']).toBe('#047857');
    expect(themeToCssVariables(clienteB)['--color-primary']).toBe('#be123c');
    expect(clienteA).not.toEqual(clienteB);
  });

  it('restaura o tema padrão ao passar configurações vazias', () => {
    const restored = resolveThemeConfig({
      primaryColor: undefined,
      secondaryColor: undefined,
      themeMode: 'light',
    });
    expect(restored.primaryColor).toBe(DEFAULT_LIGHT_THEME.primaryColor);
    expect(restored.secondaryColor).toBe(DEFAULT_LIGHT_THEME.secondaryColor);
  });
});
