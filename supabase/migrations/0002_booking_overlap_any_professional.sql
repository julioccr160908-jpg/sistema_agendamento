-- 0002 — Impede conflitos quando o profissional é "qualquer um".
-- A EXCLUDE de 0001 não compara NULLs; este trigger cobre os casos em que
-- uma reserva sem profissional colide com outra reserva ativa.

create or replace function public.prevent_booking_overlap_any_professional()
returns trigger
language plpgsql
as $$
begin
  -- Serializa inserções/alterações de agenda dentro da transação. O volume
  -- esperado por instalação é baixo e isto torna a garantia independente de
  -- quantos processos/serverless instances estejam ativos.
  perform pg_advisory_xact_lock(741203);

  if new.status in ('pending', 'confirmed') and exists (
    select 1
      from public.bookings b
     where b.id <> coalesce(new.id, gen_random_uuid())
       and b.status in ('pending', 'confirmed')
       and b.starts_at < new.ends_at
       and new.starts_at < b.ends_at
       and (b.professional_id is null
            or new.professional_id is null
            or b.professional_id = new.professional_id)
  ) then
    raise exception using
      errcode = '23P01',
      message = 'booking interval overlaps an active booking';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_no_overlap_any_professional on public.bookings;
create trigger bookings_no_overlap_any_professional
before insert or update of professional_id, starts_at, ends_at, status
on public.bookings
for each row execute function public.prevent_booking_overlap_any_professional();
