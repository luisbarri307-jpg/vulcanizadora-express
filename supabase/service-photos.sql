alter table public.service_requests add column has_photo boolean not null default false;

create table public.service_photos (
  request_id uuid primary key references public.service_requests(id) on delete cascade,
  jpeg_base64 text not null check(length(jpeg_base64) between 8 and 2000000)
);
alter table public.service_photos enable row level security;
create policy service_photos_read on public.service_photos for select to authenticated using (
  exists (select 1 from public.service_requests r where r.id=request_id)
);
revoke all on public.service_photos from public,anon,authenticated;
grant select on public.service_photos to authenticated;

-- The server calls this only after authenticating the customer and approving the photo.
-- The request and photograph are committed together.
create function public.create_photographed_request(
  customer uuid, vehicle uuid, service_name text, details text, jpeg text
) returns uuid language plpgsql set search_path='' as $$
declare
  created uuid;
begin
  if not exists (select 1 from public.profiles p where p.id=customer and p.role='cliente') then
    raise insufficient_privilege;
  end if;
  insert into public.service_requests(customer_id,vehicle_id,service,description,has_photo)
  values(customer,vehicle,service_name,details,true) returning id into created;
  insert into public.service_photos(request_id,jpeg_base64) values(created,jpeg);
  return created;
end; $$;
revoke all on function public.create_photographed_request(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.create_photographed_request(uuid,uuid,text,text,text) to service_role;
grant select on public.profiles to service_role;
grant insert,select on public.service_requests to service_role;
grant insert on public.service_photos to service_role;
