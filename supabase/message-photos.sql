alter table public.service_messages
  add column photo_state text check(photo_state in ('pendiente','aprobada','rechazada','fallida')),
  drop constraint service_messages_content_check,
  add constraint service_messages_content_check check(
    char_length(btrim(content)) <= 2000 and (photo_state is not null or char_length(btrim(content)) > 0)
  );

create policy service_messages_publish_photo on public.service_messages
  as restrictive for select to authenticated using (
    photo_state is null or photo_state='aprobada' or sender_id=(select auth.uid())
  );

create table public.service_message_photos (
  message_id bigint primary key references public.service_messages(id) on delete cascade,
  jpeg_base64 text not null check(char_length(jpeg_base64) between 8 and 2000000)
);
alter table public.service_message_photos enable row level security;
revoke all on public.service_message_photos from public,anon,authenticated;
grant select on public.service_message_photos to authenticated;
create policy service_message_photos_participants on public.service_message_photos for select to authenticated using (
  exists (
    select 1 from public.service_messages m join public.service_requests r on r.id=m.request_id
    where m.id=service_message_photos.message_id and m.photo_state='aprobada' and (
      ((select private.current_role())='cliente' and r.customer_id=(select auth.uid()))
      or ((select private.current_role())='trabajador' and m.channel='trabajador' and r.assigned_worker=(select auth.uid()))
      or ((select private.current_role())='administrador' and m.channel='administrador')
    )
  )
);

create function private.start_message_photo(approval_key text, service_id uuid, conversation text, caption text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  author uuid := auth.uid();
  author_role text := private.current_role();
  created jsonb;
begin
  if author is null or private.photo_queue_key_matches(approval_key) is distinct from true
    or conversation is null or conversation not in ('trabajador','administrador')
    or not exists (
      select 1 from public.service_requests r where r.id=service_id and (
        (author_role='cliente' and r.customer_id=author and (conversation='administrador' or r.assigned_worker is not null))
        or (author_role='trabajador' and conversation='trabajador' and r.assigned_worker=author)
        or (author_role='administrador' and conversation='administrador')
      )
    ) then
    raise insufficient_privilege;
  end if;
  insert into public.service_messages(request_id,channel,sender_id,content,photo_state)
    values(service_id,conversation,author,caption,'pendiente')
    returning jsonb_build_object('id',id,'sender_id',sender_id,'content',content,
      'created_at',created_at,'photo_state',photo_state) into created;
  return created;
end;
$$;

create function private.finish_message_photo(approval_key text, message bigint, result text, jpeg text)
returns void language plpgsql security definer set search_path='' as $$
declare
  author uuid := auth.uid();
  author_role text := private.current_role();
  updated bigint;
begin
  if author is null or private.photo_queue_key_matches(approval_key) is distinct from true then
    raise insufficient_privilege;
  end if;
  if result is null or result not in ('aprobada','rechazada','fallida')
    or (result='aprobada') is distinct from (jpeg is not null)
    or (jpeg is not null and (char_length(jpeg) not between 8 and 2000000 or left(jpeg,4)<>'/9j/')) then
    raise invalid_parameter_value;
  end if;
  update public.service_messages m set photo_state=result
    from public.service_requests r
    where m.id=message and m.request_id=r.id and m.sender_id=author and m.photo_state='pendiente' and (
      (author_role='cliente' and r.customer_id=author and (m.channel='administrador' or r.assigned_worker is not null))
      or (author_role='trabajador' and m.channel='trabajador' and r.assigned_worker=author)
      or (author_role='administrador' and m.channel='administrador')
    ) returning m.id into updated;
  if updated is not null and result='aprobada' then
    insert into public.service_message_photos(message_id,jpeg_base64) values(updated,jpeg);
  end if;
end;
$$;

create function public.start_message_photo(approval_key text, service_id uuid, conversation text, caption text)
returns jsonb language sql set search_path='' as $$
  select private.start_message_photo(approval_key,service_id,conversation,caption)
$$;
create function public.finish_message_photo(approval_key text, message bigint, result text, jpeg text)
returns void language sql set search_path='' as $$
  select private.finish_message_photo(approval_key,message,result,jpeg)
$$;

revoke all on function private.start_message_photo(text,uuid,text,text), public.start_message_photo(text,uuid,text,text),
  private.finish_message_photo(text,bigint,text,text), public.finish_message_photo(text,bigint,text,text) from public,anon,authenticated;
grant execute on function private.start_message_photo(text,uuid,text,text), public.start_message_photo(text,uuid,text,text),
  private.finish_message_photo(text,bigint,text,text), public.finish_message_photo(text,bigint,text,text) to authenticated;
