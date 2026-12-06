create index if not exists order_items_menu_item_id_idx on public.order_items(menu_item_id);
create index if not exists orders_confirmed_by_idx on public.orders(confirmed_by);
create index if not exists orders_created_by_idx on public.orders(created_by);
create index if not exists refunds_order_id_idx on public.refunds(order_id);

drop policy if exists "Staff can manage menu" on public.menu_items;
create policy "Staff can manage menu" on public.menu_items for all to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Customers can view own orders" on public.orders;
create policy "Customers can view own orders" on public.orders for select to authenticated
using ((select auth.uid()) = user_id or (select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));

drop policy if exists "Customers can view their order items" on public.order_items;
create policy "Customers can view their order items" on public.order_items for select to authenticated
using (exists (
  select 1 from public.orders o where o.id=order_id
  and (o.user_id=(select auth.uid()) or (select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'))
));

drop policy if exists "Staff can read restaurant settings" on public.restaurant_settings;
create policy "Staff can read restaurant settings" on public.restaurant_settings for select to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
drop policy if exists "Staff can update restaurant settings" on public.restaurant_settings;
create policy "Staff can update restaurant settings" on public.restaurant_settings for all to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Staff can view receipt jobs" on public.receipt_jobs;
create policy "Staff can view receipt jobs" on public.receipt_jobs for select to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));

drop policy if exists "Staff can view refunds" on public.refunds;
create policy "Staff can view refunds" on public.refunds for select to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
