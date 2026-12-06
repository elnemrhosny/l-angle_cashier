-- Customer favorites and the secure checkout / cashier queue fields.
-- Applied with the Supabase migration runner; safe to reapply to an existing schema.

alter table public.orders
  add column if not exists source text not null default 'counter'
    check (source in ('counter', 'online')),
  add column if not exists checkout_request_id uuid,
  add column if not exists checkout_session_id text,
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirmed_by uuid references auth.users(id) on delete set null;

create unique index if not exists orders_checkout_request_id_idx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

create unique index if not exists orders_checkout_session_id_idx
  on public.orders (checkout_session_id)
  where checkout_session_id is not null;

create index if not exists orders_online_queue_idx
  on public.orders (created_at asc)
  where source = 'online' and status = 'paid' and payment_status = 'paid';

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  -- The storefront can temporarily use the local fallback catalog while the
  -- final menu is being entered into menu_items, so don't constrain this ID.
  menu_item_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, menu_item_id)
);
alter table public.favorites drop constraint if exists favorites_menu_item_id_fkey;

alter table public.favorites enable row level security;
drop policy if exists "Users view own favorites" on public.favorites;
create policy "Users view own favorites" on public.favorites
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users add own favorites" on public.favorites;
create policy "Users add own favorites" on public.favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users remove own favorites" on public.favorites;
create policy "Users remove own favorites" on public.favorites
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Explicit Data API grants are required in addition to RLS policies.
grant select on public.menu_items to anon, authenticated;
-- Menu mutations go through an admin-gated Edge Function; no broad client DML grant.
grant select on public.orders, public.order_items to authenticated;
grant select, insert, delete on public.favorites to authenticated;
