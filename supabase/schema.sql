create schema if not exists private;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null check(length(full_name) between 1 and 100),
 role text not null default 'cliente' check(role in ('cliente','trabajador','administrador')),
 created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create function private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Cliente'),100));
 return new;
end; $$;
revoke all on function private.create_profile() from public, anon, authenticated;
create trigger new_account after insert on auth.users for each row execute function private.create_profile();
create function private.current_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.profiles where id = (select auth.uid()) and (select auth.uid()) is not null
$$;
revoke all on function private.current_role() from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.current_role() to authenticated;
create policy profiles_read on public.profiles for select to authenticated using(id=(select auth.uid()) or (select private.current_role())='administrador');
create table public.vehicles(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null default auth.uid() references public.profiles(id),
 make text not null check(length(trim(make)) between 1 and 50),
 model text not null check(length(trim(model)) between 1 and 80),
 plate text not null check(length(trim(plate)) between 1 and 20),
 created_at timestamptz not null default now(),
 unique(id,customer_id)
);
create index on public.vehicles(customer_id);
alter table public.vehicles enable row level security;
create policy vehicles_read on public.vehicles for select to authenticated using(customer_id=(select auth.uid()) or (select private.current_role())='administrador');
create policy vehicles_insert on public.vehicles for insert to authenticated with check(customer_id=(select auth.uid()) and (select private.current_role())='cliente');
create table public.service_requests(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null default auth.uid() references public.profiles(id),
 vehicle_id uuid not null,
 service text not null check(length(trim(service)) between 1 and 100),
 description text not null default '' check(length(description)<=2000),
 status text not null default 'recibida' check(status in ('recibida','diagnostico','reparacion','listo')),
 assigned_worker uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 foreign key(vehicle_id,customer_id) references public.vehicles(id,customer_id)
);
create index on public.service_requests(customer_id);
create index on public.service_requests(assigned_worker);
create index on public.service_requests(vehicle_id,customer_id);
alter table public.service_requests enable row level security;
create policy requests_read on public.service_requests for select to authenticated using(customer_id=(select auth.uid()) or (select private.current_role())='administrador' or (assigned_worker=(select auth.uid()) and (select private.current_role())='trabajador'));
create policy requests_insert on public.service_requests for insert to authenticated with check(customer_id=(select auth.uid()) and (select private.current_role())='cliente' and status='recibida' and assigned_worker is null);
create policy requests_update on public.service_requests for update to authenticated using((select private.current_role())='administrador' or (assigned_worker=(select auth.uid()) and (select private.current_role())='trabajador')) with check((select private.current_role())='administrador' or (assigned_worker=(select auth.uid()) and (select private.current_role())='trabajador'));
create function private.guard_request_update() returns trigger language plpgsql set search_path='' as $$
begin
 if new.customer_id is distinct from old.customer_id or new.vehicle_id is distinct from old.vehicle_id or new.service is distinct from old.service or new.description is distinct from old.description then raise exception 'Immutable request fields'; end if;
 if new.assigned_worker is distinct from old.assigned_worker then
  if private.current_role() is distinct from 'administrador' then raise exception 'Only administrator can assign'; end if;
  if new.assigned_worker is not null and not exists(select 1 from public.profiles where id=new.assigned_worker and role='trabajador') then raise exception 'Worker required'; end if;
 end if;
 return new;
end; $$;
revoke all on function private.guard_request_update() from public,anon;
create trigger guard_request before update on public.service_requests for each row execute function private.guard_request_update();
revoke all on public.profiles,public.vehicles,public.service_requests from anon,authenticated;
grant select on public.profiles,public.vehicles,public.service_requests to authenticated;
grant insert(make,model,plate) on public.vehicles to authenticated;
grant insert(vehicle_id,service,description) on public.service_requests to authenticated;
grant update(status,assigned_worker) on public.service_requests to authenticated;
