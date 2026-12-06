-- Edge Functions use the service_role key server-side and need explicit
-- table privileges for the REST calls made by checkout and cashier flows.
grant select, insert, update on table public.menu_items to service_role;
grant select, insert, update on table public.orders to service_role;
grant select, insert on table public.order_items to service_role;
grant select, insert, update on table public.customer_payment_profiles to service_role;
grant select on table public.refunds to service_role;
grant select, insert on table public.receipt_jobs to service_role;
