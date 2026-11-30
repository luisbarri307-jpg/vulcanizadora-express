-- Run after service-stage-email.sql and message-photos.sql.
alter table private.service_stage_email
  add column message_id bigint references public.service_messages(id) on delete cascade,
  add column recipient_id uuid references public.profiles(id) on delete cascade,
  drop constraint service_stage_email_status_check,
  add constraint service_stage_email_status_check check (
    (status in ('recibida','diagnostico','reparacion','listo')
      and message_id is null and recipient_id is null)
    or (status in ('mensaje-trabajador','mensaje-administrador')
      and message_id is not null and recipient_id is not null)
  );

create unique index service_email_message_recipient
  on private.service_stage_email(message_id, recipient_id) where message_id is not null;

create or replace function private.enqueue_service_stage_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status is distinct from old.status then
    insert into private.service_stage_email(request_id,status) values(new.id,new.status);
  end if;
  return new;
end;
$$;

create function private.enqueue_service_message_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into private.service_stage_email(request_id,status,message_id,recipient_id)
  select r.id, 'mensaje-' || new.channel, new.id, p.id
  from public.service_requests r
  join public.profiles p on (
    (new.sender_id <> r.customer_id and p.id = r.customer_id and p.role = 'cliente')
    or (new.sender_id = r.customer_id and new.channel = 'trabajador'
      and p.id = r.assigned_worker and p.role = 'trabajador')
    or (new.sender_id = r.customer_id and new.channel = 'administrador'
      and p.role = 'administrador')
  )
  where r.id = new.request_id and p.id <> new.sender_id
  on conflict (message_id, recipient_id) where message_id is not null do nothing;
  return new;
end;
$$;

revoke all on function private.enqueue_service_message_email() from public, anon, authenticated;

create trigger enqueue_text_message_email after insert on public.service_messages
for each row when (new.photo_state is null or new.photo_state = 'aprobada')
execute function private.enqueue_service_message_email();

create trigger enqueue_approved_photo_email after update of photo_state on public.service_messages
for each row when (old.photo_state = 'pendiente' and new.photo_state = 'aprobada')
execute function private.enqueue_service_message_email();

create or replace function public.claim_service_stage_email(service_id uuid default null)
returns table(id uuid, request_id uuid, status text, recipient text, attempts integer)
language sql security definer set search_path='' as $$
  with candidate as (
    select q.id
    from private.service_stage_email q
    where q.outcome is null and q.available_at <= now()
      and q.created_at > now() - interval '30 hours'
      and (q.first_attempt_at is null or q.first_attempt_at > now() - interval '23 hours')
      and q.attempts < 5
      and (service_id is null or q.request_id = service_id)
    order by q.created_at, q.id
    limit 3
    for update skip locked
  ), claimed as (
    update private.service_stage_email q
    set available_at = now() + interval '2 minutes',
        first_attempt_at = coalesce(q.first_attempt_at, now()),
        attempts = q.attempts + 1
    from candidate c where q.id = c.id returning q.*
  )
  select q.id, q.request_id, q.status,
    case when u.email_confirmed_at is not null and u.is_anonymous is not true and (
      (q.message_id is null and p.role = 'cliente')
      or (m.id is not null and p.id <> m.sender_id and (
        (p.id = r.customer_id and p.role = 'cliente')
        or (m.channel = 'trabajador' and p.id = r.assigned_worker and p.role = 'trabajador')
        or (m.channel = 'administrador' and p.role = 'administrador')
      ))
    ) then u.email::text end,
    q.attempts
  from claimed q
  join public.service_requests r on r.id = q.request_id
  left join public.service_messages m on m.id = q.message_id and m.request_id = r.id
    and (m.photo_state is null or m.photo_state = 'aprobada')
  left join public.profiles p on p.id = coalesce(q.recipient_id, r.customer_id)
  left join auth.users u on u.id = p.id;
$$;
