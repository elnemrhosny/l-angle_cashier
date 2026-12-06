create unique index if not exists receipt_jobs_initial_order_type_idx
  on public.receipt_jobs(order_id,type)
  where duplicate = false and type in ('customer','kitchen');

create or replace function public.cashier_confirm_online_order(
  p_order_id uuid,p_staff_id uuid,p_customer_text text,p_kitchen_text text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.source <> 'online' or v_order.channel <> 'livraison' then
    raise exception 'Commande en ligne introuvable.';
  end if;
  if v_order.status='paid' and v_order.payment_status='paid' then
    update public.orders set status='preparing',confirmed_at=now(),confirmed_by=p_staff_id
      where id=v_order.id returning * into v_order;
  elsif v_order.status <> 'preparing' or v_order.payment_status <> 'paid' then
    raise exception 'Cette commande n’est pas encore payée et prête à confirmer.';
  end if;
  insert into public.receipt_jobs(order_id,type,status,text,duplicate)
    values (v_order.id,'customer','simulated',p_customer_text,false)
    on conflict (order_id,type) where duplicate=false and type in ('customer','kitchen') do nothing;
  insert into public.receipt_jobs(order_id,type,status,text,duplicate)
    values (v_order.id,'kitchen','simulated',p_kitchen_text,false)
    on conflict (order_id,type) where duplicate=false and type in ('customer','kitchen') do nothing;
  return jsonb_build_object('id',v_order.id,'status',v_order.status,'confirmed_at',v_order.confirmed_at);
end;
$$;
revoke all on function public.cashier_confirm_online_order(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.cashier_confirm_online_order(uuid,uuid,text,text) to service_role;
