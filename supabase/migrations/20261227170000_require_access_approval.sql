-- Quem se cadastra passa a aguardar a liberação de um administrador.
-- As contas que já existem não mudam.
create or replace function private.auto_join_institution()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.institution_members (institution_id, user_id, role, is_active)
  select id, new.id, 'viewer', false
  from public.institutions
  where slug = 'gabinete-5rm'
  on conflict (institution_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.auto_join_institution() from public;

-- Se algum cadastro for criado sem informar a situação, também nasce bloqueado.
alter table public.institution_members alter column is_active set default false;
alter table public.institution_members alter column role set default 'viewer';
