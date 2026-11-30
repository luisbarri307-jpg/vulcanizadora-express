-- Run after owner-and-roles.sql. Handle accounts confirmed at creation (OAuth)
-- and existing accounts confirmed later (email/password).
create or replace function private.activate_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.email_confirmed_at is not null then
    delete from private.owner_bootstrap where email=lower(new.email);
    if found then
      update public.profiles set role='administrador' where id=new.id;
    end if;
  end if;
  return new;
end; $$;

-- The existing new_account trigger creates the profile first.
create trigger verified_owner_after_profile after insert on auth.users
for each row execute function private.activate_owner();

insert into private.owner_bootstrap(email) values ('luisbarri@gmail.com')
on conflict do nothing;

with activated as (
  update public.profiles p set role='administrador'
  from auth.users u
  where p.id=u.id and lower(u.email)='luisbarri@gmail.com'
    and u.email_confirmed_at is not null
  returning p.id
)
delete from private.owner_bootstrap where email='luisbarri@gmail.com'
and exists (select 1 from activated);
