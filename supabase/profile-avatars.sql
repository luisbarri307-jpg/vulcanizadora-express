create table public.profile_avatars (
  profile_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  jpeg_base64 text not null check (char_length(jpeg_base64) between 8 and 340000 and left(jpeg_base64,4)='/9j/'),
  updated_at timestamptz not null default now()
);
alter table public.profile_avatars enable row level security;
revoke all on public.profile_avatars from public,anon,authenticated;
grant select, insert(profile_id,jpeg_base64,updated_at), update(jpeg_base64,updated_at), delete
  on public.profile_avatars to authenticated;
create policy profile_avatars_owner on public.profile_avatars for all to authenticated
  using (profile_id=(select auth.uid())) with check (profile_id=(select auth.uid()));

create function private.chat_profiles(service_id uuid, conversation text)
returns table(id uuid, full_name text, role text, avatar_version timestamptz)
language sql stable security definer set search_path='' as $$
  with allowed as (
    select r.id, r.customer_id, r.assigned_worker from public.service_requests r
    where r.id=service_id and conversation in ('administrador','trabajador') and (
      ((select private.current_role())='cliente' and r.customer_id=(select auth.uid()))
      or ((select private.current_role())='trabajador' and conversation='trabajador' and r.assigned_worker=(select auth.uid()))
      or ((select private.current_role())='administrador' and conversation='administrador')
    )
  ), people as (
    select customer_id as person_id from allowed
    union
    select assigned_worker from allowed where conversation='trabajador'
    union
    select auth.uid() from allowed
    union
    select m.sender_id from (
      select sm.sender_id from public.service_messages sm join allowed a on a.id=sm.request_id
      where sm.channel=conversation and (
        sm.photo_state is null or sm.photo_state='aprobada' or sm.sender_id=(select auth.uid())
      ) order by sm.id desc limit 100
    ) m
  )
  select p.id,p.full_name,p.role,a.updated_at
  from people join public.profiles p on p.id=people.person_id
  left join public.profile_avatars a on a.profile_id=p.id
$$;

create function private.chat_avatar(service_id uuid, conversation text, person uuid)
returns text language sql stable security definer set search_path='' as $$
  select a.jpeg_base64 from private.chat_profiles(service_id,conversation) p
  join public.profile_avatars a on a.profile_id=p.id
  where p.id=person
$$;

create function public.chat_profiles(service_id uuid, conversation text)
returns table(id uuid, full_name text, role text, avatar_version timestamptz)
language sql stable set search_path='' as $$
  select * from private.chat_profiles(service_id,conversation)
$$;
create function public.chat_avatar(service_id uuid, conversation text, person uuid)
returns text language sql stable set search_path='' as $$
  select private.chat_avatar(service_id,conversation,person)
$$;
revoke all on function private.chat_profiles(uuid,text), public.chat_profiles(uuid,text),
  private.chat_avatar(uuid,text,uuid), public.chat_avatar(uuid,text,uuid) from public,anon,authenticated;
grant execute on function private.chat_profiles(uuid,text), public.chat_profiles(uuid,text),
  private.chat_avatar(uuid,text,uuid), public.chat_avatar(uuid,text,uuid) to authenticated;
