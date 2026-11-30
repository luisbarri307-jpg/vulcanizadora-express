create function private.guard_saved_quotes() returns trigger
language plpgsql set search_path='' as $$
begin
  if jsonb_typeof(new.data->'quotes') is distinct from 'array' then
    raise check_violation;
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.data->'quotes') q
    where jsonb_typeof(q) is distinct from 'object'
       or jsonb_typeof(q->'id') is distinct from 'string'
       or jsonb_typeof(q->'order') is distinct from 'string'
       or jsonb_typeof(q->'concept') is distinct from 'string'
       or jsonb_typeof(q->'cents') is distinct from 'number'
       or coalesce(q->>'cents','') !~ '^[1-9][0-9]{0,15}$'
       or coalesce(q->>'status','') not in ('Pendiente','Autorizada','Rechazada')
  ) or exists (
    select 1 from jsonb_array_elements(new.data->'quotes') q
    group by q->>'id' having count(*) > 1
  ) or exists (
    select 1 from jsonb_array_elements(old.data->'quotes') previous
    left join jsonb_array_elements(new.data->'quotes') submitted
      on submitted->>'id'=previous->>'id'
    where submitted is null or
      (submitted - 'status') is distinct from (previous - 'status') or
      (previous->>'status' <> 'Pendiente' and submitted->>'status' is distinct from previous->>'status')
  ) or exists (
    select 1 from jsonb_array_elements(new.data->'quotes') submitted
    where submitted->>'status' <> 'Pendiente' and not exists (
      select 1 from jsonb_array_elements(old.data->'quotes') previous
      where previous->>'id'=submitted->>'id'
    )
  ) then
    raise check_violation using message='Saved quotes cannot be changed or removed';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_saved_quotes() from public, anon, authenticated;
create trigger guard_saved_quotes before update of data on public.workshop_operations
for each row execute function private.guard_saved_quotes();

create table private.workshop_write_audit (
  revision integer primary key,
  actor uuid,
  happened_at timestamptz not null default now()
);
alter table private.workshop_write_audit enable row level security;
revoke all on private.workshop_write_audit from public, anon, authenticated;

create function private.audit_workshop_write() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into private.workshop_write_audit(revision,actor) values(new.revision,auth.uid());
  return new;
end;
$$;
revoke all on function private.audit_workshop_write() from public, anon, authenticated;
create trigger audit_workshop_write after update on public.workshop_operations
for each row execute function private.audit_workshop_write();
