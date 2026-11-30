-- Run after service-photos.sql. The application uses a key restricted to
-- creating an approved photo for the currently authenticated customer.
create table private.photo_detector_key (
  singleton boolean primary key default true check(singleton),
  key_hash bytea not null check(octet_length(key_hash)=32)
);
revoke all on private.photo_detector_key from public,anon,authenticated;

create function private.save_detected_photo(
  approval_key text, vehicle uuid, service_name text, details text, jpeg text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  customer uuid := auth.uid();
begin
  if customer is null or approval_key is null or approval_key !~ '^[0-9a-f]{64}$'
    or not exists (
      select 1 from private.photo_detector_key k
      where k.key_hash = pg_catalog.sha256(pg_catalog.convert_to(approval_key,'UTF8'))
    ) then
    raise insufficient_privilege;
  end if;
  return public.create_photographed_request(customer,vehicle,service_name,details,jpeg);
end; $$;
revoke all on function private.save_detected_photo(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function private.save_detected_photo(text,uuid,text,text,text) to authenticated;

create function public.save_detected_photo(
  approval_key text, vehicle uuid, service_name text, details text, jpeg text
) returns uuid language sql set search_path='' as $$
  select private.save_detected_photo(approval_key,vehicle,service_name,details,jpeg)
$$;
revoke all on function public.save_detected_photo(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.save_detected_photo(text,uuid,text,text,text) to authenticated;
