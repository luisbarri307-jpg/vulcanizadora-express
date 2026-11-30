alter table public.service_requests add column photo_state text
  check (photo_state in ('pendiente','aprobada','rechazada','fallida'));

create function private.photo_queue_key_matches(approval_key text)
returns boolean language sql stable set search_path='' as $$
  select approval_key ~ '^[0-9a-f]{64}$' and exists (
    select 1 from private.photo_detector_key k
    where k.key_hash = pg_catalog.sha256(pg_catalog.convert_to(approval_key,'UTF8'))
  )
$$;
revoke all on function private.photo_queue_key_matches(text) from public,anon,authenticated;

create function private.start_photo_job(approval_key text, vehicle uuid, service_name text, details text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  customer uuid := auth.uid();
  created uuid;
begin
  if private.photo_queue_key_matches(approval_key) is distinct from true
    or not exists (select 1 from public.profiles p where p.id=customer and p.role='cliente')
    or not exists (select 1 from public.vehicles v where v.id=vehicle and v.customer_id=customer) then
    raise insufficient_privilege;
  end if;
  insert into public.service_requests(customer_id,vehicle_id,service,description,photo_state)
  values(customer,vehicle,service_name,details,'pendiente') returning id into created;
  return created;
end;
$$;

create function private.finish_photo_job(approval_key text, request uuid, result text, jpeg text)
returns void language plpgsql security definer set search_path='' as $$
declare
  updated uuid;
  customer uuid := auth.uid();
begin
  if private.photo_queue_key_matches(approval_key) is distinct from true
    or customer is null
    or not exists (select 1 from public.profiles p where p.id=customer and p.role='cliente') then
    raise insufficient_privilege;
  end if;
  if result is null or result not in ('aprobada','rechazada','fallida')
    or (result='aprobada') is distinct from (jpeg is not null)
    or (jpeg is not null and (char_length(jpeg) not between 8 and 2000000 or left(jpeg,4)<>'/9j/')) then
    raise invalid_parameter_value;
  end if;
  update public.service_requests set photo_state=result,has_photo=(result='aprobada')
    where id=request and customer_id=customer and photo_state='pendiente' returning id into updated;
  if updated is not null and result='aprobada' then
    insert into public.service_photos(request_id,jpeg_base64) values(updated,jpeg);
  end if;
end;
$$;

create function public.start_photo_job(approval_key text, vehicle uuid, service_name text, details text)
returns uuid language sql set search_path='' as $$
  select private.start_photo_job(approval_key,vehicle,service_name,details)
$$;
create function public.finish_photo_job(approval_key text, request uuid, result text, jpeg text)
returns void language sql set search_path='' as $$
  select private.finish_photo_job(approval_key,request,result,jpeg)
$$;

revoke all on function private.start_photo_job(text,uuid,text,text), public.start_photo_job(text,uuid,text,text),
  private.finish_photo_job(text,uuid,text,text), public.finish_photo_job(text,uuid,text,text) from public,anon,authenticated;
grant execute on function private.start_photo_job(text,uuid,text,text), public.start_photo_job(text,uuid,text,text) to authenticated;
grant execute on function private.finish_photo_job(text,uuid,text,text), public.finish_photo_job(text,uuid,text,text) to authenticated;
