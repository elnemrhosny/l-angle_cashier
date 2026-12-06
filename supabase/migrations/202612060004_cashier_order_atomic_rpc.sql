-- Safe redefinition for installations that already applied the data schema migration.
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
