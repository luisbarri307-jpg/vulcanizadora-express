create unique index vehicles_customer_plate_unique on public.vehicles(customer_id,upper(regexp_replace(plate,'[^A-Za-z0-9]','','g')));
alter table public.vehicles add constraint valid_plate check(plate ~ '^[A-Z0-9]{3,15}$');
alter table public.vehicles add constraint nonblank_vehicle_fields check(make=btrim(make) and model=btrim(model) and make !~ '[<>]' and model !~ '[<>]');
alter table public.service_requests add constraint allowed_service check(service in ('Diagnóstico','Mantenimiento','Revisión general'));
alter table public.service_requests add constraint request_description_length check(length(btrim(description)) between 5 and 2000);
create unique index service_request_one_open on public.service_requests(vehicle_id,service) where status <> 'listo';
