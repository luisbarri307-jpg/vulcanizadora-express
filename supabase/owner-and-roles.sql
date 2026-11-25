create table private.owner_bootstrap(email text primary key);
revoke all on private.owner_bootstrap from public,anon,authenticated;
insert into private.owner_bootstrap(email) values('luisbarri307@gmail.com');
create function private.activate_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is not null and exists(select 1 from private.owner_bootstrap where email=lower(new.email)) then
 update public.profiles set role='administrador' where id=new.id;
 delete from private.owner_bootstrap where email=lower(new.email);
 end if;
 return new;
end; $$;
revoke all on function private.activate_owner() from public,anon,authenticated;
create trigger activate_verified_owner after update of email_confirmed_at on auth.users for each row execute function private.activate_owner();
grant update(role) on public.profiles to authenticated;
create policy administrators_assign_workers on public.profiles for update to authenticated using((select private.current_role())='administrador' and id<>(select auth.uid()) and role<>'administrador') with check((select private.current_role())='administrador' and id<>(select auth.uid()) and role in ('cliente','trabajador'));
