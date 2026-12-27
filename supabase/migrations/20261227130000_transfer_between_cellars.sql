-- Transferência de garrafas entre adegas em uma única transação: baixa na origem e
-- entrada no mesmo rótulo da adega de destino, que é criado quando ainda não existe.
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

    -- Mesmos campos do índice único de lote: rótulo, safra, adega e custo.
    select id into v_target_id
    from public.wines
    where institution_id = v_institution_id
      and archived_at is null
      and location = p_target
      and lower(btrim(name)) = lower(btrim(v_source.name))
      and coalesce(vintage, 0) = coalesce(v_source.vintage, 0)
      and coalesce(unit_value, -1) = coalesce(v_source.unit_value, -1);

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
