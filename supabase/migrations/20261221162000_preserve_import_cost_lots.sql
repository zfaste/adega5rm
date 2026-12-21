-- Mantém lotes do mesmo rótulo em uma única adega quando houver valores unitários diferentes.
-- Importações de saldo inicial ficam em wine_imports e não se tornam entradas operacionais.
drop index if exists public.wines_institution_name_vintage_location_unique;
create unique index if not exists wines_institution_name_vintage_location_cost_unique
  on public.wines (
    institution_id,
    lower(btrim(name)),
    coalesce(vintage, 0),
    lower(btrim(location)),
    coalesce(unit_value, -1)
  )
  where archived_at is null;

create or replace function public.log_initial_wine_entry()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.initial_quantity > 0 and new.import_id is null then
    insert into public.wine_movements (user_id, institution_id, wine_id, kind, quantity, note, occurred_at)
    values (new.user_id, new.institution_id, new.id, 'entrada', new.initial_quantity, 'Estoque inicial', new.created_at);
  end if;
  return new;
end;
$$;
revoke all on function public.log_initial_wine_entry() from public, anon, authenticated;