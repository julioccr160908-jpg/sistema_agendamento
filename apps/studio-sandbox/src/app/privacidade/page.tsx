import Link from 'next/link';
import { SupabaseBookingRepo } from '@agendamento/booking-core';
import { publicClient } from '../../lib/supabase/public';
import { siteConfig } from '../../config/site';

export const dynamic = 'force-dynamic';

export default async function PrivacidadePage() {
  let companyName: string = siteConfig.nomeEmpresa;
  let contactEmail = 'juliocarneiro.dev@gmail.com';
  let address: string | null = null;

  if (publicClient) {
    try {
      const repo = new SupabaseBookingRepo(publicClient);
      const settings = await repo.findAllSettings();
      if (settings?.site) {
        companyName = settings.site.companyName || companyName;
        contactEmail = settings.site.contactEmail || contactEmail;
        address = settings.site.address ?? null;
      }
    } catch {
      // Mantém fallback caso as configurações ainda não tenham sido carregadas
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 text-neutral-800">
      <Link href="/" className="text-sm text-neutral-500 hover:underline">
        ← Voltar para a página inicial
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight">Política de Privacidade</h1>
      <p className="mt-2 text-sm text-neutral-500">
        Controlador dos dados: <strong>{companyName}</strong>
        {address ? ` — ${address}` : ''}
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-neutral-700">
        <section>
          <h2 className="text-lg font-semibold text-neutral-900">1. Dados coletados</h2>
          <p className="mt-1">
            Ao realizar um agendamento, coletamos apenas os dados necessários para a prestação do serviço:
            nome, e-mail, telefone (quando informado) e eventuais observações sobre o atendimento.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-neutral-900">2. Finalidade e base legal</h2>
          <p className="mt-1">
            Os dados são utilizados exclusivamente para confirmar, gerenciar, remarcar ou cancelar seu
            horário, com base na execução de contrato ou procedimentos preliminares relacionados ao
            serviço solicitado (Art. 7º, V da LGPD).
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-neutral-900">3. Compartilhamento e armazenamento</h2>
          <p className="mt-1">
            Suas informações não são vendidas ou compartilhadas com terceiros para fins comerciais,
            ficando armazenadas em infraestrutura segura apenas pelo período necessário ao atendimento e
            ao cumprimento de eventuais obrigações legais.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-neutral-900">4. Seus direitos e contato</h2>
          <p className="mt-1">
            Você pode solicitar a confirmação, exportação, correção ou anonimização/exclusão dos seus
            dados pessoais a qualquer momento pelo e-mail:{' '}
            <a href={`mailto:${contactEmail}`} className="font-medium underline">
              {contactEmail}
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
