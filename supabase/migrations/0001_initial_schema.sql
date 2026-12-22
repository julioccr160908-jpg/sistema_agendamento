-- ============================================================
-- 0001 — Schema inicial da plataforma de agendamento
-- Aplicar individualmente em cada projeto Supabase de cliente.
-- ============================================================

-- Serviços oferecidos
create table if not exists public.services (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 120),
  description   text,
  duration_min  int  not null check (duration_min between 5 and 480),
  price_cents   int  not null default 0 check (price_cents >= 0),
  active        boolean not null default true,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Profissionais
create table if not exists public.professionals (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  bio         text,
  email       text,
  phone       text,
  active      boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Quem atende o quê
create table if not exists public.professional_services (
  professional_id uuid not null references public.professionals(id) on delete cascade,
  service_id      uuid not null references public.services(id) on delete cascade,
  primary key (professional_id, service_id)
);

-- Expediente (null = horário padrão da empresa)
create table if not exists public.business_hours (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid references public.professionals(id) on delete cascade,
  weekday         int  not null check (weekday between 0 and 6),
  start_time      time not null,
  end_time        time not null,
  break_start     time,
  break_end       time,
  check (end_time > start_time),
  check (break_start is null or (break_end is not null and break_end > break_start))
);

-- Ausências (férias, licenças, bloqueios) — inclusive da empresa inteira
create table if not exists public.time_offs (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid references public.professionals(id) on delete cascade,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  reason          text,
  check (ends_at > starts_at)
);

-- Feriados (recurring_yearly = repete todo ano, ex.: 01-01)
create table if not exists public.holidays (
  id               uuid primary key default gen_random_uuid(),
  date             date not null,
  name             text not null,
  recurring_yearly boolean not null default false,
  unique (date, name)
);

-- Agendamentos
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  service_id      uuid not null references public.services(id) on delete restrict,
  professional_id uuid references public.professionals(id) on delete set null,
  customer_name   text not null check (char_length(customer_name) between 1 and 120),
  customer_phone  text not null check (char_length(customer_phone) between 10 and 11),
  customer_email  text,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  status          text not null default 'pending'
                  check (status in ('pending','confirmed','cancelled','completed','no_show')),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists bookings_professional_starts_idx
  on public.bookings (professional_id, starts_at);
create index if not exists bookings_starts_at_idx on public.bookings (starts_at);

-- Configurações (singleton — uma linha)
create table if not exists public.settings (
  id                   int primary key default 1 check (id = 1),
  company_name         text not null default 'Minha Empresa',
  timezone             text not null default 'America/Sao_Paulo',
  slot_granularity_min int  not null default 30  check (slot_granularity_min between 5 and 120),
  min_lead_time_hours  int  not null default 1   check (min_lead_time_hours between 0 and 168),
  max_advance_days     int  not null default 60  check (max_advance_days between 1 and 365),
  buffer_min           int  not null default 0   check (buffer_min between 0 and 120),
  show_prices          boolean not null default true,
  contact_phone        text,
  contact_email        text,
  address              text,
  updated_at           timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- Log de auditoria (fase 4+)
create table if not exists public.audit_log (
  id         uuid primary key default gen_random_uuid(),
  actor      text,
  action     text not null,
  entity     text not null,
  entity_id  uuid,
  payload    jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- PREVENÇÃO DE DOUBLE-BOOKING (garantia absoluta no banco)
-- Dois agendamentos ativos do mesmo profissional não podem
-- sobrepor-se, mesmo sob concorrência extrema.
-- ============================================================
create extension if not exists btree_gist;

alter table public.bookings add constraint bookings_no_overlap
  exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'confirmed'));

-- ============================================================
-- ROW LEVEL SECURITY
-- Leitura pública mínima; escrita só via service_role (Server Actions)
-- ou usuários autenticados (painel).
-- ============================================================
alter table public.services    enable row level security;
alter table public.professionals enable row level security;
alter table public.professional_services enable row level security;
alter table public.business_hours enable row level security;
alter table public.time_offs   enable row level security;
alter table public.holidays    enable row level security;
alter table public.bookings    enable row level security;
alter table public.settings    enable row level security;
alter table public.audit_log   enable row level security;

-- Catálogo público: leitura anônima permitida (somente linhas ativas)
create policy "public read active services"
  on public.services for select to anon, authenticated
  using (active = true);
create policy "authenticated manage services"
  on public.services for all to authenticated
  using (true) with check (true);

create policy "public read active professionals"
  on public.professionals for select to anon, authenticated
  using (active = true);
create policy "authenticated manage professionals"
  on public.professionals for all to authenticated
  using (true) with check (true);

create policy "public read links"
  on public.professional_services for select to anon, authenticated
  using (true);
create policy "authenticated manage links"
  on public.professional_services for all to authenticated
  using (true) with check (true);

create policy "public read business hours"
  on public.business_hours for select to anon, authenticated
  using (true);
create policy "authenticated manage business hours"
  on public.business_hours for all to authenticated
  using (true) with check (true);

create policy "public read holidays"
  on public.holidays for select to anon, authenticated
  using (true);
create policy "authenticated manage holidays"
  on public.holidays for all to authenticated
  using (true) with check (true);

-- Ausências e agendamentos: NADA público
create policy "authenticated manage time offs"
  on public.time_offs for all to authenticated
  using (true) with check (true);

create policy "authenticated read own bookings"
  on public.bookings for select to authenticated
  using (true);
-- Inserção pública NÃO existe: criação de agendamento passa por Server Action
-- com service_role após validação server-side (rate limiting + Zod + revalidação).
create policy "authenticated manage bookings"
  on public.bookings for all to authenticated
  using (true) with check (true);

-- Settings: leitura pública (timezone, preços), escrita autenticada
create policy "public read settings"
  on public.settings for select to anon, authenticated
  using (true);
create policy "authenticated manage settings"
  on public.settings for all to authenticated
  using (true) with check (true);

-- Audit log: só serviço (service_role bypassa RLS); nenhuma policy = bloqueado.
