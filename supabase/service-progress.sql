create table public.service_progress (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  phase text not null check (phase in ('recibida','diagnostico','reparacion','listo')),
  zone text not null check (zone in ('general','motor','frente','trasera','ruedas_delanteras','ruedas_traseras','interior','inferior')),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index service_progress_request_time_idx on public.service_progress(request_id,created_at desc);
alter table public.service_progress enable row level security;
revoke all on public.service_progress from public, anon, authenticated;
grant select, insert (request_id,phase,zone,title,note) on public.service_progress to authenticated;

create policy service_progress_participants_read on public.service_progress for select to authenticated using (
  (select private.current_role()) = 'administrador'
  or exists (
    select 1 from public.service_requests r
    where r.id = service_progress.request_id
      and (
        r.customer_id = (select auth.uid())
        or ((select private.current_role()) = 'trabajador' and r.assigned_worker = (select auth.uid()))
      )
  )
);
create policy service_progress_staff_insert on public.service_progress for insert to authenticated with check (
  (select private.current_role()) = 'administrador'
  or (
    (select private.current_role()) = 'trabajador'
    and exists (
      select 1 from public.service_requests r
      where r.id = service_progress.request_id and r.assigned_worker = (select auth.uid())
    )
  )
);
