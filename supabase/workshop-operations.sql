create table public.workshop_operations (
  id integer primary key check (id=1),
  revision integer not null default 0 check(revision>=0),
  data jsonb not null check(jsonb_typeof(data)='object' and coalesce(data->'version'='1'::jsonb,false) and octet_length(data::text)<=1900000)
);
insert into public.workshop_operations(id,data) values(
  1,'{"version":1,"vehicles":[],"orders":[],"quotes":[],"appointments":[],"inventory":[],"ledger":[],"notifications":[],"assistantDraft":""}'
);
alter table public.workshop_operations enable row level security;
revoke all on public.workshop_operations from public,anon,authenticated;
grant select on public.workshop_operations to authenticated;
grant update(revision,data) on public.workshop_operations to authenticated;
create policy operations_admin_read on public.workshop_operations for select to authenticated
using ((select private.current_role())='administrador');
create policy operations_admin_update on public.workshop_operations for update to authenticated
using ((select private.current_role())='administrador')
with check ((select private.current_role())='administrador');

create function private.guard_operations_revision() returns trigger language plpgsql set search_path='' as $$
begin
  if new.revision <> old.revision + 1 then raise check_violation; end if;
  return new;
end; $$;
revoke all on function private.guard_operations_revision() from public,anon,authenticated;
create trigger guard_operations_revision before update on public.workshop_operations
for each row execute function private.guard_operations_revision();
