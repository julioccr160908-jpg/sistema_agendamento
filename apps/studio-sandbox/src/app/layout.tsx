import type { Metadata } from 'next';
import { siteConfig } from '../config/site';
import { getPublicTheme } from './agendar/actions';
import { themeToCssVariables } from '../lib/theme';
import { ThemeProvider } from '../components/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: `${siteConfig.nomeEmpresa} — Agendamento online`,
  description: siteConfig.heroSubtitulo,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const themeRes = await getPublicTheme();
  const initialTheme = themeRes.ok
    ? themeRes.data
    : {
        companyName: siteConfig.nomeEmpresa,
        primaryColor: '#b45309',
        secondaryColor: '#1e293b',
        backgroundColor: '#fafafa',
        surfaceColor: '#ffffff',
        foregroundColor: '#171717',
        accentColor: '#d97706',
        logoUrl: null,
        themeMode: 'light' as const,
      };
  const cssVars = themeToCssVariables(initialTheme) as React.CSSProperties;

  return (
    <html lang="pt-BR" data-public-theme={initialTheme.themeMode} style={cssVars}>
      <body>
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
