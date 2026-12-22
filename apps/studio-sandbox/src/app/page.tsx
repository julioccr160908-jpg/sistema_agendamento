import Link from 'next/link';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { publicClient } from '../lib/supabase/public';
import { siteConfig } from '../config/site';

export const dynamic = 'force-dynamic';

/** Landing page compacta, com identidade visual configurada no painel. */
export default async function Home() {
  let companyName: string = siteConfig.nomeEmpresa;
  let primaryColor = '#7a5c40';
  let secondaryColor = '#8f6f4e';
  let logoUrl: string | null = null;
  let themeMode: 'light' | 'dark' = 'light';

  if (publicClient) {
    try {
      const repo = new SupabaseBookingRepo(publicClient);
      const settings = await repo.findAllSettings();
      if (settings?.site) {
        companyName = settings.site.companyName || companyName;
        primaryColor = settings.site.primaryColor || primaryColor;
        secondaryColor = settings.site.secondaryColor || secondaryColor;
        logoUrl = settings.site.logoUrl ?? null;
        themeMode = settings.site.themeMode ?? 'light';
      }
    } catch {
      // Mantém fallback estático se o banco ainda não tiver a migration 0004
    }
  }

  return (
    <main className={`flex min-h-dvh items-center justify-center px-4 py-10 text-center ${themeMode === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-neutral-50 text-neutral-900'}`}>
      <section className="motion-fade-up w-full max-w-lg">
        <div className="mb-8 flex min-h-16 items-center justify-center">
          {logoUrl
            ? <img src={logoUrl} alt={companyName} className="max-h-16 max-w-56 object-contain" />
            : <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: secondaryColor }}>{companyName}</p>}
        </div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: secondaryColor }}>Agendamento online</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Página principal</h1>
        <p className={`mx-auto mt-3 max-w-sm text-base ${themeMode === 'dark' ? 'text-slate-300' : 'text-neutral-600'}`}>
          Escolha um horário para o seu próximo atendimento.
        </p>
        <Link
          href="/agendar"
          style={{ backgroundColor: primaryColor }}
          className="motion-shimmer motion-lift mt-7 inline-flex min-h-12 w-full items-center justify-center rounded-xl px-8 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-auto sm:min-w-48"
        >
          Agendar
        </Link>
        <footer className="mt-10 text-sm text-neutral-400">
          <Link href="/privacidade" className="transition-colors hover:underline">
          Privacidade
          </Link>
        </footer>
      </section>
    </main>
  );
}
