alter table public.orders
  drop constraint if exists orders_online_orders_require_card_payment;

alter table public.orders
  add constraint orders_online_orders_require_card_payment
  check (
    source is distinct from 'online'
    or (payment_method = 'card' and payment_status <> 'pay_on_delivery')
  );
