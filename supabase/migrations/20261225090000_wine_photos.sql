create table public.wine_photos (
  wine_id uuid primary key references public.wines(id) on delete cascade,
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
  data_base64 text not null check (length(data_base64) between 1 and 6990508),
  updated_at timestamptz not null default now()
);
alter table public.wine_photos enable row level security;
revoke all on public.wine_photos from public, anon, authenticated;
grant select, insert, update on public.wine_photos to authenticated;
create policy wine_photos_read on public.wine_photos for select to authenticated using (exists (select 1 from public.wines w where w.id = wine_id and private.has_institution_role(w.institution_id, array['admin','operator','viewer'])));
create policy wine_photos_insert on public.wine_photos for insert to authenticated with check (exists (select 1 from public.wines w where w.id = wine_id and private.has_institution_role(w.institution_id, array['admin','operator'])));
create policy wine_photos_update on public.wine_photos for update to authenticated using (exists (select 1 from public.wines w where w.id = wine_id and private.has_institution_role(w.institution_id, array['admin','operator']))) with check (exists (select 1 from public.wines w where w.id = wine_id and private.has_institution_role(w.institution_id, array['admin','operator'])));

create function public.set_wine_photo(p_wine_id uuid, p_content_type text, p_data_base64 text) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if p_content_type not in ('image/jpeg','image/png','image/webp') or p_data_base64 is null or length(p_data_base64) not between 1 and 6990508 then raise exception 'Foto inválida'; end if;
  if not exists (select 1 from public.wines w where w.id=p_wine_id and w.archived_at is null and private.has_institution_role(w.institution_id, array['admin','operator'])) then raise exception 'Garrafa não encontrada ou acesso negado'; end if;
  insert into public.wine_photos(wine_id, content_type, data_base64) values(p_wine_id,p_content_type,p_data_base64)
    on conflict(wine_id) do update set content_type=excluded.content_type, data_base64=excluded.data_base64, updated_at=now();
  update public.wines set image_path='photo-db:' || p_wine_id::text, image_url=null, image_source='Envio do usuário' where id=p_wine_id;
  if not found then raise exception 'Não foi possível atualizar a garrafa'; end if;
end $$;
revoke all on function public.set_wine_photo(uuid,text,text) from public, anon;
grant execute on function public.set_wine_photo(uuid,text,text) to authenticated;
