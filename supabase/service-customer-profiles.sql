create function private.service_customer_profiles()
returns table(id uuid, full_name text, role text, avatar_version timestamptz)
language sql stable security definer set search_path='' as $$
  select p.id,p.full_name,p.role,a.updated_at
  from public.profiles p left join public.profile_avatars a on a.profile_id=p.id
  where exists (
    select 1 from public.service_requests r where r.customer_id=p.id and (
      ((select private.current_role())='cliente' and r.customer_id=(select auth.uid()))
      or ((select private.current_role())='trabajador' and r.assigned_worker=(select auth.uid()))
      or (select private.current_role())='administrador'
    )
  )
$$;
create function public.service_customer_profiles()
returns table(id uuid, full_name text, role text, avatar_version timestamptz)
language sql stable set search_path='' as $$
  select * from private.service_customer_profiles()
$$;
revoke all on function private.service_customer_profiles(),public.service_customer_profiles() from public,anon,authenticated;
grant execute on function private.service_customer_profiles(),public.service_customer_profiles() to authenticated;
