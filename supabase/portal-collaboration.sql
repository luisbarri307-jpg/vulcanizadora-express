create table private.worker_enrollments (
  email text primary key,
  created_at timestamptz not null default now()
);
revoke all on private.worker_enrollments from public,anon,authenticated;

create function private.add_worker(worker_email text) returns text
language plpgsql security definer set search_path='' as $$
declare
  account_id uuid;
  account_verified boolean;
begin
  if private.current_role() is distinct from 'administrador' then
    raise insufficient_privilege;
  end if;
  if worker_email is null or length(worker_email)>254
    or worker_email <> lower(worker_email)
    or worker_email !~ '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+$' then
    raise check_violation;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(worker_email, 0));
  select u.id, u.email_confirmed_at is not null into account_id, account_verified
  from auth.users u where lower(u.email)=worker_email and u.is_sso_user=false;
  if exists(select 1 from private.owner_bootstrap where email=worker_email)
    or exists(select 1 from public.profiles where id=account_id and role='administrador') then
    return 'administrador';
  end if;
  if account_verified then
    update public.profiles set role='trabajador' where id=account_id and role='cliente';
    return 'trabajador';
  end if;
  insert into private.worker_enrollments(email) values(worker_email) on conflict do nothing;
  return 'pendiente';
end; $$;

create function private.activate_worker() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null and not new.is_sso_user then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lower(new.email), 0));
    delete from private.worker_enrollments where email=lower(new.email);
    if found then
      update public.profiles set role='trabajador' where id=new.id and role='cliente';
    end if;
  end if;
  return new;
end; $$;

create trigger worker_after_profile after insert on auth.users
for each row execute function private.activate_worker();
create trigger worker_after_confirmation after update of email_confirmed_at on auth.users
for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function private.activate_worker();

create function private.pending_workers() returns table(email text)
language sql stable security definer set search_path='' as $$
  select e.email from private.worker_enrollments e
  where (select private.current_role())='administrador' order by e.created_at desc
$$;
revoke all on function private.activate_worker(), private.add_worker(text), private.pending_workers() from public,anon,authenticated;
grant execute on function private.add_worker(text), private.pending_workers() to authenticated;

create function public.add_worker(worker_email text) returns text
language sql set search_path='' as $$ select private.add_worker(worker_email) $$;
create function public.pending_workers() returns table(email text)
language sql stable set search_path='' as $$ select * from private.pending_workers() $$;
revoke all on function public.add_worker(text), public.pending_workers() from public,anon,authenticated;
grant execute on function public.add_worker(text), public.pending_workers() to authenticated;

create table public.service_messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests(id) on delete cascade,
  channel text not null check(channel in ('trabajador','administrador')),
  sender_id uuid not null default auth.uid() references public.profiles(id),
  content text not null check(length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.service_messages(request_id,channel,id desc);
create index on public.service_messages(sender_id);
alter table public.service_messages enable row level security;
create policy service_messages_read on public.service_messages for select to authenticated using (
  exists(select 1 from public.service_requests r where r.id=request_id and (
    ((select private.current_role())='cliente' and r.customer_id=(select auth.uid()))
    or ((select private.current_role())='trabajador' and channel='trabajador' and r.assigned_worker=(select auth.uid()))
    or ((select private.current_role())='administrador' and channel='administrador')
  ))
);
create policy service_messages_write on public.service_messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and exists(select 1 from public.service_requests r where r.id=request_id and (
    ((select private.current_role())='cliente' and r.customer_id=(select auth.uid()) and (channel='administrador' or r.assigned_worker is not null))
    or ((select private.current_role())='trabajador' and channel='trabajador' and r.assigned_worker=(select auth.uid()))
    or ((select private.current_role())='administrador' and channel='administrador')
  ))
);
revoke all on public.service_messages from public,anon,authenticated;
grant select on public.service_messages to authenticated;
grant insert(request_id,channel,content) on public.service_messages to authenticated;

create table public.repair_directory (
  id uuid primary key default gen_random_uuid(),
  make text not null check(length(btrim(make)) between 1 and 50),
  model text not null check(length(btrim(model)) between 1 and 80),
  notes text not null default '' check(length(notes)<=300)
);
create unique index repair_directory_make_model on public.repair_directory(lower(make),lower(model));
alter table public.repair_directory enable row level security;
create policy repair_directory_admin on public.repair_directory for all to authenticated
using ((select private.current_role())='administrador')
with check ((select private.current_role())='administrador');
revoke all on public.repair_directory from public,anon,authenticated;
grant select,delete on public.repair_directory to authenticated;
grant insert(make,model,notes) on public.repair_directory to authenticated;
