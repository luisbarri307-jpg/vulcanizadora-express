create table public.service_activity (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests(id) on delete cascade,
  kind text not null check(kind in ('status','assignment')),
  value text not null,
  happened_at timestamptz not null default now()
);
create index on public.service_activity(request_id,id desc);
alter table public.service_activity enable row level security;
revoke all on public.service_activity from public,anon,authenticated;
grant select on public.service_activity to authenticated;
create policy service_activity_staff_read on public.service_activity for select to authenticated using (
  (select private.current_role())='administrador'
  or (
    (select private.current_role())='trabajador'
    and exists (
      select 1 from public.service_requests r
      where r.id=service_activity.request_id and r.assigned_worker=(select auth.uid())
    )
  )
);

create function private.record_service_activity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status is distinct from old.status then
    insert into public.service_activity(request_id,kind,value)
    values(new.id,'status',new.status);
  end if;
  if new.assigned_worker is distinct from old.assigned_worker then
    insert into public.service_activity(request_id,kind,value) values(
      new.id,'assignment',
      case when new.assigned_worker is null then 'retirado'
           when old.assigned_worker is null then 'asignado'
           else 'reasignado' end
    );
  end if;
  return new;
end; $$;
revoke all on function private.record_service_activity() from public,anon,authenticated;
create trigger record_service_activity after update of status,assigned_worker on public.service_requests
for each row execute function private.record_service_activity();

create function private.service_contact_names(service_id uuid)
returns table(customer_name text, worker_name text)
language sql stable security definer set search_path='' as $$
  select customer.full_name, worker.full_name
  from public.service_requests r
  join public.profiles customer on customer.id=r.customer_id
  left join public.profiles worker on worker.id=r.assigned_worker
  where r.id=service_id and (
    (select private.current_role())='administrador'
    or ((select private.current_role())='trabajador' and r.assigned_worker=(select auth.uid()))
  )
$$;
revoke all on function private.service_contact_names(uuid) from public,anon,authenticated;
grant execute on function private.service_contact_names(uuid) to authenticated;

create function public.service_contact_names(service_id uuid)
returns table(customer_name text, worker_name text)
language sql stable set search_path='' as $$
  select * from private.service_contact_names(service_id)
$$;
revoke all on function public.service_contact_names(uuid) from public,anon,authenticated;
grant execute on function public.service_contact_names(uuid) to authenticated;
