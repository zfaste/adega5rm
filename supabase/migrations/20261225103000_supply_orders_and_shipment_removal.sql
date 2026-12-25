alter table public.shipment_followups add column deleted_at timestamptz;
grant update (deleted_at) on public.shipment_followups to authenticated;

create table public.supply_orders (
  movement_id uuid primary key references public.wine_movements(id),
  institution_id uuid not null references public.institutions(id),
  order_number text not null check (length(btrim(order_number)) between 1 and 30),
  order_year integer not null check (order_year between 2000 and 2100),
  request_date date not null,
  requesting_unit text not null default '',
  destination_unit text not null default '',
  transport_unit text not null default '',
  destination_ug text not null default '',
  reference text not null default '',
  observations text not null default '',
  model text not null check (model in ('one','two')),
  updated_at timestamptz not null default now(),
  check (length(requesting_unit)<=200 and length(destination_unit)<=200 and length(transport_unit)<=200 and length(destination_ug)<=200 and length(reference)<=300 and length(observations)<=3000)
);
alter table public.supply_orders enable row level security;
revoke all on public.supply_orders from public, anon, authenticated;
grant select, insert, update on public.supply_orders to authenticated;
create policy supply_orders_read on public.supply_orders for select to authenticated using (private.has_institution_role(institution_id, array['admin','operator','viewer']));
create policy supply_orders_insert on public.supply_orders for insert to authenticated with check (private.has_institution_role(institution_id, array['admin','operator']) and exists(select 1 from public.wine_movements m where m.id = supply_orders.movement_id and m.institution_id = supply_orders.institution_id and m.kind = 'saida'));
create policy supply_orders_update on public.supply_orders for update to authenticated using (private.has_institution_role(institution_id, array['admin','operator'])) with check (private.has_institution_role(institution_id, array['admin','operator']) and exists(select 1 from public.wine_movements m where m.id = supply_orders.movement_id and m.institution_id = supply_orders.institution_id and m.kind = 'saida'));
