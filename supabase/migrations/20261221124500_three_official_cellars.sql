-- Três locais oficiais; a localização pendente é permitida apenas para o fluxo de importação inicial.
-- O mesmo rótulo e a mesma safra podem existir em locais diferentes, mantendo saldos independentes.
begin;

do $$
begin
  if exists (
    select 1 from public.wines
    where location not in ('Adega 1', 'Adega 2', 'Adega 5º B Sup', 'Localização a confirmar')
  ) then
    raise exception 'Existem localizações antigas que precisam ser revisadas antes da migração';
  end if;
end $$;

alter table public.wines
  drop constraint if exists wines_location_three_adegas_check;

alter table public.wines
  add constraint wines_location_three_adegas_check
  check (location in ('Adega 1', 'Adega 2', 'Adega 5º B Sup', 'Localização a confirmar'));

drop index if exists public.wines_user_name_vintage_unique;

create unique index if not exists wines_institution_name_vintage_location_unique
  on public.wines (institution_id, lower(btrim(name)), coalesce(vintage, 0), lower(btrim(location)))
  where archived_at is null;

commit;
