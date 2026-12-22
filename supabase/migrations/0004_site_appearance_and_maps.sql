-- 0004 — Link de localização (Google Maps) e cores de aparência em settings.

alter table public.settings
  add column if not exists maps_url text,
  add column if not exists primary_color text,
  add column if not exists secondary_color text;
alter table public.settings add column if not exists logo_url text;
alter table public.settings add column if not exists theme_mode text not null default 'light' check (theme_mode in ('light', 'dark'));
