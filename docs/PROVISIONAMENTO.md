# Runbook — Provisionamento de novo cliente

> Processo para criar uma instalação nova a partir do sandbox (template).
> Tempo estimado após os primeiros: 1–2 horas.

## Pré-requisitos
- Acesso ao repositório template (este monorepo).
- Conta Supabase (org do prestador) e conta Vercel.
- Dados do cliente: nome, contatos, cores de marca, logo, domínio.

## Passos

### 1. Repositório da instalação
1. Copie `apps/studio-sandbox` para um novo repositório `cliente-<nome>`.
   (Quando o Core estiver no GitHub Packages, a instalação referencia `@agendamento/booking-core@x.y.z` em vez de copiar o workspace.)
2. Ajuste `package.json` (name: `cliente-<nome>`), `src/config/site.ts` e `tailwind.config.ts` (cores da marca).
3. Substitua os `{{PLACEHOLDER}}` do `site.ts` pelo conteúdo real.

### 2. Supabase do cliente
1. Crie um **novo projeto** na org (`cliente-<nome>`).
2. Rode as migrations na ordem:
   ```bash
   supabase link --project-ref <ref-do-projeto>
   supabase db push
   ```
   (ou cole cada arquivo de `supabase/migrations/` no SQL Editor, em ordem numérica)
3. Em Authentication → Users, crie o usuário administrador do cliente.
4. Copie as chaves: Settings → API (URL, anon, service_role).

### 3. Variáveis de ambiente (Vercel + local)
Preencha `.env.local` a partir de `.env.example`:
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # nunca ao navegador
```
Cadastre as mesmas 3 na Vercel (Project → Settings → Environment Variables).

### 4. Deploy e domínio
1. Importe o repo na Vercel e faça o deploy.
2. Aponte o domínio do cliente (DNS `CNAME` → Vercel).

### 5. Configuração inicial no painel
1. Login em `/painel` com o usuário criado.
2. Cadastre serviços, profissionais, expediente, feriados.
3. Revise Configurações (timezone, granularidade, antecedência, buffer).

### 6. Registro da instalação
Adicione uma linha no registro de clientes (`docs/CLIENTES.md` ou planilha interna):

| Cliente | Instalação (repo) | Core versão | Migrations aplicadas | Supabase ref | Vercel projeto | Última atualização |
|---|---|---|---|---|---|---|

Esse registro é a base do controle de atualizações e rollback (ver `docs/ATUALIZACOES.md`).

## Checklist de aceite
- [ ] `/agendar` lista serviços do cliente
- [ ] Agendamento de teste criado e visível no painel
- [ ] Conflito testado (mesmo horário 2× → segundo recebe 409 amigável)
- [ ] E-mails/contatos do cliente corretos no site
- [ ] Rodapé com crédito do desenvolvedor
