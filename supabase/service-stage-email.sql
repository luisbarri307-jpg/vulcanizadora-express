create table private.service_stage_email (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  status text not null check (status in ('diagnostico','reparacion','listo')),
  created_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  available_at timestamptz not null default now(),
  attempts integer not null default 0,
  outcome text check (outcome in ('accepted','skipped','failed'))
);

alter table private.service_stage_email enable row level security;
revoke all on private.service_stage_email from public, anon, authenticated;
create index service_stage_email_pending on private.service_stage_email(available_at)
  where outcome is null;

create function private.enqueue_service_stage_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  stages constant text[] := array['recibida','diagnostico','reparacion','listo'];
begin
  if array_position(stages, new.status) > array_position(stages, old.status) then
    insert into private.service_stage_email(request_id,status) values(new.id,new.status);
  end if;
  return new;
end;
$$;

revoke all on function private.enqueue_service_stage_email() from public, anon, authenticated;
create trigger enqueue_service_stage_email after update of status on public.service_requests
for each row execute function private.enqueue_service_stage_email();

create function public.claim_service_stage_email(service_id uuid default null)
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
    order by q.created_at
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
    case when u.email_confirmed_at is not null and u.is_anonymous is not true
      and r.status = q.status then u.email end,
    q.attempts
  from claimed q
  join public.service_requests r on r.id = q.request_id
  join auth.users u on u.id = r.customer_id;
$$;

create function public.finish_service_stage_email(event_id uuid, attempt integer, result text)
returns void language sql security definer set search_path='' as $$
  update private.service_stage_email
  set outcome = case when result = 'retry' and attempt >= 5 then 'failed'
                     when result = 'retry' then null else result end,
      available_at = now() + interval '1 minute'
  where id = event_id and outcome is null and attempts = attempt
    and result in ('accepted','skipped','failed','retry');
$$;

revoke all on function public.claim_service_stage_email(uuid),
  public.finish_service_stage_email(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.claim_service_stage_email(uuid),
  public.finish_service_stage_email(uuid,integer,text) to service_role;
