-- Supabase is the shared source of truth for cashier, website, and customer data.
alter table public.orders
  add column if not exists cashier_request_id uuid,
  add column if not exists cashier_request_hash text,
  add column if not exists tendered_cents integer not null default 0,
  add column if not exists refunded_cents integer not null default 0,
  add column if not exists fee_refunded boolean not null default false,
  add column if not exists created_by uuid references auth.users(id) on delete set null;

create unique index if not exists orders_cashier_request_id_idx
  on public.orders (cashier_request_id) where cashier_request_id is not null;

alter table public.order_items
  add column if not exists category_snapshot text not null default '',
  add column if not exists details jsonb not null default '[]'::jsonb,
  add column if not exists refunded_quantity integer not null default 0 check (refunded_quantity >= 0);

create table if not exists public.restaurant_settings (
  id integer primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.restaurant_settings enable row level security;
drop policy if exists "Staff can read restaurant settings" on public.restaurant_settings;
create policy "Staff can read restaurant settings" on public.restaurant_settings
  for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
drop policy if exists "Staff can update restaurant settings" on public.restaurant_settings;
create policy "Staff can update restaurant settings" on public.restaurant_settings
  for all to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'))
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
grant select on public.restaurant_settings to authenticated;
insert into public.restaurant_settings(id,data) values (1,
  '{"sauces":[],"meats":["Kebab","Viande hachée","Cordon bleu","Nuggets","Tenders","Curry","Escalope","Merguez"],"supplements":[{"id":"extra-0","name":"Cheddar","price":150},{"id":"extra-1","name":"Kiri","price":150},{"id":"extra-2","name":"Boursin","price":150},{"id":"extra-3","name":"Raclette","price":150},{"id":"extra-4","name":"Chèvre","price":150},{"id":"extra-5","name":"Œuf","price":150},{"id":"extra-6","name":"Galette de pommes de terre","price":150},{"id":"extra-7","name":"Lardons","price":150},{"id":"extra-8","name":"Bacon","price":150},{"id":"extra-9","name":"Mozzarella","price":150}],"gratins":[{"id":"gratin-0","name":"Chèvre","price":250},{"id":"gratin-1","name":"Mozzarella","price":250},{"id":"gratin-2","name":"Raclette","price":250},{"id":"gratin-3","name":"Cheddar","price":250}],"deliveryFee":null}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.receipt_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  type text not null check (type in ('customer','kitchen','refund')),
  status text not null default 'simulated' check (status in ('simulated','queued','printed','failed')),
  created_at timestamptz not null default now(),
  text text not null,
  duplicate boolean not null default false
);
alter table public.receipt_jobs enable row level security;
drop policy if exists "Staff can view receipt jobs" on public.receipt_jobs;
create policy "Staff can view receipt jobs" on public.receipt_jobs
  for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
grant select on public.receipt_jobs to authenticated;

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  request_id uuid not null unique,
  amount_cents integer not null check (amount_cents > 0),
  day date not null,
  created_at timestamptz not null default now(),
  reason text not null,
  items jsonb not null default '[]'::jsonb
);
alter table public.refunds enable row level security;
drop policy if exists "Staff can view refunds" on public.refunds;
create policy "Staff can view refunds" on public.refunds
  for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','cashier'));
grant select on public.refunds to authenticated;

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (length(label) between 1 and 40),
  recipient_name text not null check (length(recipient_name) between 1 and 120),
  phone text not null check (length(phone) between 1 and 40),
  address text not null check (length(address) between 1 and 500),
  postal_code text not null default '',
  city text not null default 'Angers',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists customer_addresses_user_idx on public.customer_addresses(user_id,created_at desc);
create unique index if not exists customer_addresses_one_default_idx on public.customer_addresses(user_id) where is_default;
alter table public.customer_addresses enable row level security;
drop policy if exists "Users manage own addresses" on public.customer_addresses;
create policy "Users manage own addresses" on public.customer_addresses
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select,insert,update,delete on public.customer_addresses to authenticated;

-- Stripe customer identifiers are server-only. Never store PAN or CVC in Supabase.
create table if not exists public.customer_payment_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.customer_payment_profiles enable row level security;

-- One transaction commits a counter sale, its immutable line snapshots, and both receipt jobs.
create or replace function public.cashier_create_order(p_order jsonb, p_items jsonb, p_receipts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_request_id uuid := (p_order->>'cashier_request_id')::uuid;
begin
  insert into public.orders(
    cashier_request_id,cashier_request_hash,created_by,source,status,channel,payment_method,payment_status,
    customer_name,customer_email,customer_phone,delivery_address,comment,
    subtotal_cents,delivery_fee_cents,total_cents,tendered_cents,refunded_cents,fee_refunded,locale
  ) values (
    v_request_id,p_order->>'cashier_request_hash',(p_order->>'created_by')::uuid,'counter',p_order->>'status',
    p_order->>'channel',p_order->>'payment_method',p_order->>'payment_status',p_order->>'customer_name',
    p_order->>'customer_email',p_order->>'customer_phone',p_order->>'delivery_address',coalesce(p_order->>'comment',''),
    (p_order->>'subtotal_cents')::integer,(p_order->>'delivery_fee_cents')::integer,(p_order->>'total_cents')::integer,
    (p_order->>'tendered_cents')::integer,0,false,coalesce(p_order->>'locale','fr')
  ) on conflict (cashier_request_id) do nothing returning * into v_order;

  if not found then
    select * into strict v_order from public.orders where cashier_request_id=v_request_id for update;
    if v_order.cashier_request_hash is distinct from p_order->>'cashier_request_hash' then
      raise exception 'Cette demande de caisse a déjà été utilisée avec un autre contenu.';
    end if;
    return jsonb_build_object('order',to_jsonb(v_order),'idempotent',true);
  end if;

  insert into public.order_items(order_id,menu_item_id,name_snapshot,quantity,unit_price_cents,choices,instructions,category_snapshot,details)
  select v_order.id,x.menu_item_id,x.name_snapshot,x.quantity,x.unit_price_cents,coalesce(x.choices,'{}'::jsonb),
    coalesce(x.instructions,''),coalesce(x.category_snapshot,''),coalesce(x.details,'[]'::jsonb)
  from jsonb_to_recordset(p_items) as x(
    menu_item_id text,name_snapshot text,quantity integer,unit_price_cents integer,choices jsonb,
    instructions text,category_snapshot text,details jsonb
  );

  insert into public.receipt_jobs(order_id,type,status,text,duplicate)
  select v_order.id,x.type,'simulated',x.text,false
  from jsonb_to_recordset(p_receipts) as x(type text,text text);

  return jsonb_build_object('order',to_jsonb(v_order),'idempotent',false);
end;
$$;
revoke all on function public.cashier_create_order(jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.cashier_create_order(jsonb,jsonb,jsonb) to service_role;
