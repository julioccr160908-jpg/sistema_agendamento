-- 0005 — Tema visual público (claro/escuro).

alter table public.settings
  add column if not exists theme_mode text not null default 'light';

alter table public.settings
  drop constraint if exists settings_theme_mode_check;

alter table public.settings
  add constraint settings_theme_mode_check
  check (theme_mode in ('light', 'dark'));
