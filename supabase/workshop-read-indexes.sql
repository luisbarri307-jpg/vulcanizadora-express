create index service_requests_recent_idx on public.service_requests(created_at desc);
create index service_requests_customer_recent_idx on public.service_requests(customer_id,created_at desc);
create index service_requests_worker_recent_idx on public.service_requests(assigned_worker,created_at desc);
create index vehicles_customer_recent_idx on public.vehicles(customer_id,created_at desc);
