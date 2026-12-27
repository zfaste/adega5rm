-- Um rótulo passa a ter um único cadastro por adega. Compras por preços diferentes, que antes
-- viravam cadastros repetidos, ficam somadas e com o detalhe de cada lote nas observações.
-- Os cadastros repetidos são arquivados com as quantidades originais, para consulta.
with lots as (
  select
    id, unit_value, initial_quantity, quantity_out, current_stock,
    first_value(id) over grouped as keeper_id,
    count(*) over (partition by institution_id, lower(btrim(name)), coalesce(vintage, 0), location) as copies
  from public.wines
  where archived_at is null
  window grouped as (
    partition by institution_id, lower(btrim(name)), coalesce(vintage, 0), location
    order by current_stock desc, created_at, id
  )
), merged as (
  select
    keeper_id,
    sum(initial_quantity)::integer as initial_quantity,
    sum(quantity_out)::integer as quantity_out,
    sum(current_stock)::integer as current_stock,
    round(sum(unit_value * current_stock) / nullif(sum(current_stock) filter (where unit_value is not null), 0), 2) as average_cost,
    'Lotes unidos em um só cadastro: ' || string_agg(
      current_stock || ' a ' || coalesce('R$ ' || replace(to_char(unit_value, 'FM999999990.00'), '.', ','), 'custo não informado'),
      '; ' order by current_stock desc, id
    ) || '.' as note
  from lots
  where copies > 1
  group by keeper_id
), kept as (
  update public.wines wine
  set initial_quantity = merged.initial_quantity,
      quantity_out = merged.quantity_out,
      current_stock = merged.current_stock,
      unit_value = coalesce(merged.average_cost, wine.unit_value),
      history_notes = concat_ws(E'\n', nullif(wine.history_notes, ''), merged.note),
      updated_at = now()
  from merged
  where wine.id = merged.keeper_id
  returning wine.id
)
update public.wines wine
set archived_at = now(),
    history_notes = concat_ws(E'\n', nullif(wine.history_notes, ''), 'Lote unido ao cadastro principal deste rótulo.'),
    updated_at = now()
from lots
where wine.id = lots.id and lots.copies > 1 and lots.id <> lots.keeper_id;

drop index if exists public.wines_institution_name_vintage_location_cost_unique;
create unique index if not exists wines_institution_name_vintage_location_unique
  on public.wines (institution_id, lower(btrim(name)), coalesce(vintage, 0), lower(btrim(location)))
  where archived_at is null;

-- A transferência soma no cadastro que já existe na adega de destino, seja qual for o custo.
create or replace function public.transfer_wine_stock(p_items jsonb, p_target text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  item record;
  v_source public.wines%rowtype;
  v_target_id uuid;
  v_institution_id uuid;
  v_reference text := 'Transferência: ' || p_target;
begin
  if p_target is null or p_target not in ('Adega 1', 'Adega 2', 'Adega 5º B Sup') then
    raise exception 'Escolha uma das três adegas como destino';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Informe ao menos uma garrafa para a transferência';
  end if;

  v_institution_id := private.current_institution_id();
  if v_institution_id is null or not private.has_institution_role(v_institution_id, array['admin', 'operator']) then
    raise exception 'Você não tem permissão para movimentar este estoque';
  end if;

  for item in
    select (value ->> 'wine_id')::uuid as wine_id, sum((value ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items)
    group by (value ->> 'wine_id')::uuid
    order by (value ->> 'wine_id')::uuid
  loop
    if item.quantity is null or item.quantity > 2147483647 then
      raise exception 'Quantidade inválida';
    end if;

    select * into v_source
    from public.wines
    where id = item.wine_id and institution_id = v_institution_id and archived_at is null
    for update;
    if not found then raise exception 'Garrafa não encontrada ou arquivada'; end if;
    if v_source.location = p_target then
      raise exception '% já está na %', v_source.name, p_target;
    end if;

    -- Mesmos campos do índice único: rótulo, safra e adega.
    select id into v_target_id
    from public.wines
    where institution_id = v_institution_id
      and archived_at is null
      and location = p_target
      and lower(btrim(name)) = lower(btrim(v_source.name))
      and coalesce(vintage, 0) = coalesce(v_source.vintage, 0);

    if v_target_id is null then
      insert into public.wines (
        user_id, institution_id, name, winery, vintage, grape_variety, wine_type, country, volume_ml,
        reference_price, unit_value, location, minimum_stock, initial_quantity, quantity_out, current_stock,
        image_path, image_url, image_source, image_license, source_provider, source_url
      ) values (
        (select auth.uid()), v_institution_id, v_source.name, v_source.winery, v_source.vintage, v_source.grape_variety, v_source.wine_type, v_source.country, v_source.volume_ml,
        v_source.reference_price, v_source.unit_value, p_target, 0, 0, 0, 0,
        v_source.image_path, v_source.image_url, v_source.image_source, v_source.image_license, v_source.source_provider, v_source.source_url
      ) returning id into v_target_id;

      if v_source.image_path like 'photo-db:%' then
        insert into public.wine_photos (wine_id, content_type, data_base64)
        select v_target_id, content_type, data_base64 from public.wine_photos where wine_id = v_source.id;
        update public.wines set image_path = 'photo-db:' || v_target_id::text where id = v_target_id;
      end if;
    end if;

    perform public.record_wine_movement(v_source.id, 'saida', item.quantity::integer, p_note, v_reference);
    perform public.record_wine_movement(v_target_id, 'entrada', item.quantity::integer, p_note, v_reference);
  end loop;
end;
$$;

revoke all on function public.transfer_wine_stock(jsonb, text, text) from public, anon;
grant execute on function public.transfer_wine_stock(jsonb, text, text) to authenticated;
