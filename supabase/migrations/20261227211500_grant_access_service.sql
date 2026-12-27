-- A função manage-members, que atende a tela Acessos, usa service_role e não tinha permissão
-- nestas tabelas: todo administrador era recusado.
grant select, insert, update on table public.institution_members to service_role;
grant select, update on table public.access_requests to service_role;
