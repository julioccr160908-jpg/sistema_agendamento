-- 0007 — Restrição de políticas RLS administrativas por papel `admin` no JWT.
-- Compatível com migrations 0001..0006 sem alterar histórico já aplicado.

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- Serviços
drop policy if exists "authenticated manage services" on public.services;
create policy "admin manage services"
  on public.services for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Profissionais
drop policy if exists "authenticated manage professionals" on public.professionals;
create policy "admin manage professionals"
  on public.professionals for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Vínculos profissional-serviço
drop policy if exists "authenticated manage links" on public.professional_services;
create policy "admin manage links"
  on public.professional_services for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Expediente
drop policy if exists "authenticated manage business hours" on public.business_hours;
create policy "admin manage business hours"
  on public.business_hours for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Feriados
drop policy if exists "authenticated manage holidays" on public.holidays;
create policy "admin manage holidays"
  on public.holidays for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Ausências
drop policy if exists "authenticated manage time offs" on public.time_offs;
create policy "admin manage time offs"
  on public.time_offs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Agendamentos
drop policy if exists "authenticated read own bookings" on public.bookings;
drop policy if exists "authenticated manage bookings" on public.bookings;
create policy "admin manage bookings"
  on public.bookings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Configurações
drop policy if exists "authenticated manage settings" on public.settings;
create policy "admin manage settings"
  on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
