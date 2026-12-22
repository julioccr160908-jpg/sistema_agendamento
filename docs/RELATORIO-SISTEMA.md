# Relatório completo do sistema de agendamento

**Projeto:** Plataforma de Agendamento Personalizável  
**Estado:** funcional em desenvolvimento e pronta para configuração com Supabase  
**Stack:** Next.js 14, React 18, TypeScript, Supabase, PostgreSQL, Zod, Tailwind CSS e Vitest

## 1. Resumo executivo

O projeto é uma plataforma de agendamento composta por duas partes principais:

1. `packages/booking-core`: núcleo reutilizável com regras de negócio, cálculo de disponibilidade, validações, integração com Supabase e testes.
2. `apps/studio-sandbox`: instalação Next.js de referência contendo landing page, página pública de agendamento, login e painel administrativo.

Cada cliente deverá possuir sua própria aplicação Next.js, seu próprio projeto Supabase, suas próprias credenciais e seu próprio deploy. O sistema não utiliza uma tabela central de clientes nem `tenant_id`.

## 2. Arquitetura

```text
Cliente final
    │
    ▼
Next.js /agendar ───────┐
Next.js /painel ────────┤
                         ▼
              @agendamento/booking-core
                         │
                         ▼
                 Supabase individual
              Auth + PostgreSQL + RLS
```

O Next.js fornece as credenciais e o cliente Supabase ao Core. O Core não lê variáveis de ambiente de clientes e não possui credenciais próprias.

## 3. Estrutura de pastas

```text
sistema_agendamento_V2/
├── apps/
│   └── studio-sandbox/
│       ├── src/app/
│       │   ├── agendar/              # área pública
│       │   ├── login/                # autenticação
│       │   ├── painel/               # painel administrativo
│       │   └── api/                  # health e dashboard
│       ├── src/lib/supabase/         # clients Supabase
│       ├── src/config/site.ts        # identidade da instalação
│       ├── .env.example
│       └── package.json
├── packages/
│   └── booking-core/
│       └── src/
│           ├── domain/               # tipos e regras puras
│           ├── services/             # slots e criação de reservas
│           ├── validation/           # schemas Zod
│           ├── supabase/             # repositórios
│           └── ui/                   # componentes compartilhados
├── supabase/migrations/              # SQL versionado
├── docs/                             # arquitetura e operação
└── .github/workflows/validate.yml    # CI
```

## 4. Funcionalidades públicas

### Página `/agendar`

O visitante pode:

- visualizar serviços ativos;
- escolher um profissional ou qualquer profissional;
- escolher uma data;
- consultar horários disponíveis;
- selecionar um horário;
- preencher nome, telefone, e-mail e observações;
- confirmar o agendamento;
- receber confirmação e código da reserva.

A disponibilidade é calculada no servidor. O navegador nunca consulta diretamente agendamentos ou dados pessoais.

### Regras aplicadas

- serviço precisa estar ativo;
- profissional precisa estar ativo e vinculado ao serviço;
- horário precisa respeitar expediente;
- feriados e ausências bloqueiam horários;
- antecedência mínima e máxima são respeitadas;
- duração e intervalo entre reservas são considerados;
- dados são validados com Zod;
- limite de requisições por IP é aplicado;
- conflitos simultâneos são rejeitados pelo servidor e pelo banco.

## 5. Funcionalidades administrativas

### Login

- Autenticação via Supabase Auth.
- Middleware protege as rotas `/painel`.
- Usuários não autenticados são redirecionados para `/login`.
- Logout disponível por rota server-side.

### Dashboard `/painel`

Exibe:

- quantidade de reservas do dia;
- reservas da semana;
- reservas pendentes;
- reservas confirmadas;
- reservas canceladas;
- total de serviços;
- total de profissionais;
- agenda do dia;
- próximos atendimentos.

### Agendamentos `/painel/agendamentos`

- listagem de reservas;
- busca por cliente, serviço ou profissional;
- filtros por status;
- paginação;
- confirmação;
- cancelamento;
- visualização de dados do cliente;
- status pendente, confirmado, cancelado, concluído e não compareceu.

### Serviços `/painel/servicos`

- criar serviço;
- editar serviço;
- desativar serviço;
- definir duração;
- definir preço;
- definir descrição;
- ordenar serviços;
- controlar disponibilidade pública.

### Profissionais `/painel/profissionais`

- criar profissional;
- editar profissional;
- ativar ou desativar;
- cadastrar telefone, e-mail, slug e biografia;
- vincular serviços atendidos;
- ordenar profissionais.

### Disponibilidade `/painel/disponibilidade`

Possui três áreas:

- horários de funcionamento;
- folgas, férias e bloqueios;
- feriados pontuais ou recorrentes.

### Configurações `/painel/configuracoes`

Permite configurar:

- nome da empresa;
- telefone;
- e-mail;
- endereço;
- fuso horário;
- granularidade dos horários;
- antecedência mínima;
- antecedência máxima;
- intervalo entre reservas;
- exibição de preços;
- notificações;
- aparência e identidade visual.

## 6. Booking Core

O pacote `@agendamento/booking-core` concentra o código que pode ser reutilizado por várias instalações.

### Domínio

Inclui os tipos:

- `Service`;
- `Professional`;
- `ProfessionalService`;
- `BusinessHour`;
- `TimeOff`;
- `Holiday`;
- `Booking`;
- `BookingSettings`;
- `SiteSettings`;
- `Slot`;
- `DaySlots`.

### Serviços principais

- cálculo de slots;
- conversão entre horário local e UTC;
- verificação de feriados;
- verificação de ausências;
- verificação de sobreposição;
- criação segura de agendamentos;
- rate limiting em memória;
- tratamento de erros de domínio.

### Repositório Supabase

O `SupabaseBookingRepo` implementa operações para:

- serviços;
- profissionais;
- vínculos de profissionais e serviços;
- horários;
- folgas;
- feriados;
- configurações;
- agendamentos;
- confirmação e cancelamento.

O client Supabase é injetado pelo aplicativo Next.js.

## 7. Banco de dados

As migrations ficam em `supabase/migrations`.

### Migration 0001

Cria:

- `services`;
- `professionals`;
- `professional_services`;
- `business_hours`;
- `time_offs`;
- `holidays`;
- `bookings`;
- `settings`;
- `audit_log`.

Também cria índices, RLS, políticas de acesso e a constraint de sobreposição do PostgreSQL.

### Migration 0002

Complementa a proteção de concorrência para reservas em que o profissional é `NULL`, ou seja, quando o cliente escolhe “qualquer profissional”. Utiliza trigger e lock transacional PostgreSQL.

## 8. Segurança

Implementações existentes:

- autenticação Supabase;
- middleware de proteção do painel;
- validação server-side com Zod;
- `service_role` somente em código server-side;
- RLS habilitado nas tabelas;
- dados de bookings e ausências não expostos ao visitante;
- cálculo de disponibilidade no servidor;
- rate limiting por IP;
- proteção contra reservas simultâneas;
- headers `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`;
- endpoint de health check sem exposição de segredos.

O endpoint `/api/health` retorna `200` quando as três variáveis Supabase estão configuradas e `503` quando a instalação está incompleta.

## 9. Variáveis de ambiente

Arquivo de referência: `apps/studio-sandbox/.env.example`.

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anonima
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role
```

A chave `SUPABASE_SERVICE_ROLE_KEY` nunca deve possuir prefixo `NEXT_PUBLIC_` e nunca deve ser enviada ao navegador.

## 10. Como executar

Na raiz do projeto:

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Para build de produção:

```bash
npm run build -w @agendamento/studio-sandbox
```

Rotas principais:

```text
/
/agendar
/login
/painel
/painel/agendamentos
/painel/servicos
/painel/profissionais
/painel/disponibilidade
/painel/configuracoes
/api/health
/api/painel/dashboard
```

## 11. Provisionamento de cliente

Para cada cliente:

1. Copiar o template da aplicação.
2. Criar um projeto Supabase independente.
3. Aplicar as migrations em ordem.
4. Criar o usuário administrador no Supabase Auth.
5. Configurar as três variáveis de ambiente.
6. Personalizar `src/config/site.ts` e o tema.
7. Publicar em um projeto Vercel independente.
8. Configurar domínio próprio.
9. Registrar a instalação em `docs/CLIENTES.md`.

O procedimento detalhado está em [PROVISIONAMENTO.md](./PROVISIONAMENTO.md).

## 12. Atualização do Core

Atualmente o Core é consumido pelo workspace npm local. A estratégia futura é publicar versões semver em GitHub Packages.

Regras:

- patch: correções compatíveis;
- minor: funcionalidades compatíveis;
- major: mudanças incompatíveis;
- migrations são aplicadas por cliente;
- atualização ocorre primeiro em um cliente piloto;
- cada instalação possui registro de versão;
- rollback é feito revertendo a versão do pacote e fazendo novo deploy;
- migrations são forward-only.

## 13. Testes e validações

Estado atual:

- `npm test`: 60 testes aprovados;
- `npm run typecheck`: aprovado;
- build Next.js: aprovado;
- testes de cálculo de slots: aprovados;
- testes de fusos horários: aprovados;
- testes de feriados: aprovados;
- testes de ausências: aprovados;
- testes de validação Zod: aprovados;
- testes de rate limiting: aprovados;
- teste de concorrência do serviço: aprovado.

O CI está definido em `.github/workflows/validate.yml` e executa instalação, type-check, testes e build.

## 14. Pendências que dependem de infraestrutura externa

O código está preparado, mas estas ações precisam ser executadas com contas reais:

- aplicar migrations em um projeto Supabase real;
- criar usuário administrador real;
- testar login com credenciais reais;
- criar uma segunda instalação Supabase;
- validar isolamento entre dois bancos reais;
- publicar o Core em GitHub Packages;
- criar deploys Vercel independentes;
- configurar domínio e HTTPS;
- configurar backups e monitoramento externo;
- revisar aviso de privacidade e retenção de dados conforme LGPD.

## 15. Conclusão

O sistema possui uma base funcional de produção em arquitetura de instalação individual por cliente. O fluxo público, o painel administrativo, o Core reutilizável, as validações, a proteção contra conflitos, as migrations, o CI e a documentação operacional estão implementados.

O próximo passo prático é configurar um projeto Supabase real, aplicar as migrations, preencher o `.env.local` e executar o fluxo completo de aceite descrito em [PRODUCAO.md](./PRODUCAO.md).
