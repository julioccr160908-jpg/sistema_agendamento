-- 0008 — Campos adicionais para temas personalizados por instalação.
-- NULL preserva os defaults específicos de light/dark calculados pelo app.

-- primary_color e secondary_color vêm da migration 0004 e não tinham CHECK.
-- Interrompe antes de alterar qualquer dado se houver valor fora do contrato
-- aceito pelo app (#RGB ou #RRGGBB). A correção desses casos exige decisão
-- explícita do operador; esta migration nunca troca cores inválidas por defaults.
do $$
declare
  invalid_primary integer;
  invalid_secondary integer;
  normalize_primary integer;
  normalize_secondary integer;
begin
  select count(*) into invalid_primary
    from public.settings
   where primary_color is not null
     and primary_color !~ '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$';
  select count(*) into invalid_secondary
    from public.settings
   where secondary_color is not null
     and secondary_color !~ '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$';

  if invalid_primary > 0 or invalid_secondary > 0 then
    raise exception 'Migration 0008 abortada: settings contém % primary_color e % secondary_color inválidos. Corrija os valores manualmente preservando a intenção visual e reaplique.',
      invalid_primary, invalid_secondary;
  end if;

  select count(*) into normalize_primary from public.settings
   where primary_color is not null and primary_color !~ '^#[0-9a-f]{6}$';
  select count(*) into normalize_secondary from public.settings
   where secondary_color is not null and secondary_color !~ '^#[0-9a-f]{6}$';
  raise notice 'Migration 0008 normalizará % primary_color e % secondary_color válidos para #rrggbb.',
    normalize_primary, normalize_secondary;
end;
$$;

-- Expansão de #RGB e conversão para minúsculas preservam exatamente a cor.
update public.settings
   set primary_color = lower(case when length(primary_color) = 4
     then '#' || substr(primary_color, 2, 1) || substr(primary_color, 2, 1)
          || substr(primary_color, 3, 1) || substr(primary_color, 3, 1)
          || substr(primary_color, 4, 1) || substr(primary_color, 4, 1)
     else primary_color end)
 where primary_color is not null and primary_color !~ '^#[0-9a-f]{6}$';

update public.settings
   set secondary_color = lower(case when length(secondary_color) = 4
     then '#' || substr(secondary_color, 2, 1) || substr(secondary_color, 2, 1)
          || substr(secondary_color, 3, 1) || substr(secondary_color, 3, 1)
          || substr(secondary_color, 4, 1) || substr(secondary_color, 4, 1)
     else secondary_color end)
 where secondary_color is not null and secondary_color !~ '^#[0-9a-f]{6}$';

alter table public.settings
  add column if not exists accent_color text default null,
  add column if not exists background_color text default null,
  add column if not exists foreground_color text default null,
  add column if not exists surface_color text default null;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_primary_color_hex_check') then
    alter table public.settings add constraint settings_primary_color_hex_check check (primary_color is null or primary_color ~ '^#[0-9a-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_secondary_color_hex_check') then
    alter table public.settings add constraint settings_secondary_color_hex_check check (secondary_color is null or secondary_color ~ '^#[0-9a-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_accent_color_hex_check') then
    alter table public.settings add constraint settings_accent_color_hex_check check (accent_color is null or accent_color ~ '^#[0-9a-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_background_color_hex_check') then
    alter table public.settings add constraint settings_background_color_hex_check check (background_color is null or background_color ~ '^#[0-9a-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_foreground_color_hex_check') then
    alter table public.settings add constraint settings_foreground_color_hex_check check (foreground_color is null or foreground_color ~ '^#[0-9a-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settings'::regclass and conname = 'settings_surface_color_hex_check') then
    alter table public.settings add constraint settings_surface_color_hex_check check (surface_color is null or surface_color ~ '^#[0-9a-f]{6}$');
  end if;
end;
$$;
