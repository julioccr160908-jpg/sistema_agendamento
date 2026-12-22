-- 0006 — Armazenamento seguro de assets públicos do site.

insert into storage.buckets (id, name, public)
values ('site-assets', 'site-assets', true)
on conflict (id) do nothing;

create policy "site assets are publicly readable"
on storage.objects for select
using (bucket_id = 'site-assets');
