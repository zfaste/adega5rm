create table public.shipment_followups (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  destination text not null check (length(btrim(destination)) between 1 and 200),
  contact text not null default '' check (length(contact) <= 300),
  wine_quantity integer not null default 0 check (wine_quantity >= 0),
  spirit_quantity integer not null default 0 check (spirit_quantity >= 0),
  status text not null default 'Em tratativas' check (status in ('Em tratativas','Aguardando transporte','Transporte confirmado','Enviado','Entregue','Cancelado')),
  transport text not null default '' check (length(transport) <= 300),
  notes text not null default '' check (length(notes) <= 3000),
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  unique (id, institution_id)
);
create table public.shipment_updates (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null,
  institution_id uuid not null,
  occurred_on date not null default current_date,
  description text not null check (length(btrim(description)) between 1 and 3000),
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  foreign key (shipment_id, institution_id) references public.shipment_followups(id, institution_id)
);
create index on public.shipment_followups(institution_id, created_at desc);
create index on public.shipment_updates(shipment_id, occurred_on desc, created_at desc);
alter table public.shipment_followups enable row level security;
alter table public.shipment_updates enable row level security;
grant select, insert on public.shipment_followups to authenticated;
grant update (destination, contact, wine_quantity, spirit_quantity, status, transport, notes) on public.shipment_followups to authenticated;
grant select, insert on public.shipment_updates to authenticated;
create policy shipment_read on public.shipment_followups for select to authenticated using (private.has_institution_role(institution_id, array['admin','operator','viewer']));
create policy shipment_insert on public.shipment_followups for insert to authenticated with check (created_by = auth.uid() and private.has_institution_role(institution_id, array['admin','operator']));
create policy shipment_update on public.shipment_followups for update to authenticated using (private.has_institution_role(institution_id, array['admin','operator'])) with check (private.has_institution_role(institution_id, array['admin','operator']));
create policy shipment_updates_read on public.shipment_updates for select to authenticated using (private.has_institution_role(institution_id, array['admin','operator','viewer']));
create policy shipment_updates_insert on public.shipment_updates for insert to authenticated with check (created_by = auth.uid() and private.has_institution_role(institution_id, array['admin','operator']));
