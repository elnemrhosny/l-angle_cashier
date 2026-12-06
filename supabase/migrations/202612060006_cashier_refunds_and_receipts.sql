alter table public.refunds add column if not exists request_hash text;

create or replace function public.cashier_create_order(p_order jsonb, p_items jsonb, p_receipts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_request_id uuid := (p_order->>'cashier_request_id')::uuid;
  v_receipt record;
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

  for v_receipt in select * from jsonb_to_recordset(p_receipts) as x(type text,receipt_text text) loop
    insert into public.receipt_jobs(order_id,type,status,text,duplicate)
    values (v_order.id,v_receipt.type,'simulated',replace(v_receipt.receipt_text,'{{orderNumber}}',lpad(v_order.order_number::text,4,'0')),false);
  end loop;
  return jsonb_build_object('order',to_jsonb(v_order),'idempotent',false);
end;
$$;
revoke all on function public.cashier_create_order(jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.cashier_create_order(jsonb,jsonb,jsonb) to service_role;

create or replace function public.cashier_refund_order(
  p_order_id uuid,p_request_id uuid,p_request_hash text,p_items jsonb,p_include_fee boolean,
  p_reason text,p_staff_id uuid,p_receipt_text text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_refund public.refunds%rowtype;
  v_line public.order_items%rowtype;
  v_item record;
  v_amount integer := 0;
  v_day date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  select * into v_refund from public.refunds where request_id=p_request_id;
  if found then
    if v_refund.request_hash is distinct from p_request_hash then raise exception 'Cette demande a déjà été utilisée avec un autre contenu.'; end if;
    return jsonb_build_object('id',v_refund.id,'orderId',v_refund.order_id,'amount',v_refund.amount_cents,'day',v_refund.day,'createdAt',v_refund.created_at,'reason',v_refund.reason);
  end if;
  if v_order.payment_status <> 'paid' then raise exception 'Un paiement non encaissé ne peut pas être remboursé.'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Sélection de remboursement invalide.'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) as x(id uuid,quantity integer) group by id having count(*)>1) then
    raise exception 'Sélection de remboursement dupliquée.';
  end if;
  for v_item in select * from jsonb_to_recordset(p_items) as x(id uuid,quantity integer) loop
    if v_item.quantity < 1 or v_item.quantity > 99 then raise exception 'Quantité de remboursement invalide.'; end if;
    select * into v_line from public.order_items where id=v_item.id and order_id=p_order_id for update;
    if not found or v_item.quantity > v_line.quantity-v_line.refunded_quantity then raise exception 'Quantité de remboursement invalide.'; end if;
    v_amount := v_amount + v_item.quantity*v_line.unit_price_cents;
  end loop;
  if p_include_fee then
    if v_order.delivery_fee_cents <= 0 or v_order.fee_refunded then raise exception 'Frais non remboursables.'; end if;
    v_amount := v_amount+v_order.delivery_fee_cents;
  end if;
  if v_amount <= 0 or v_amount > v_order.total_cents-v_order.refunded_cents then raise exception 'Montant de remboursement invalide.'; end if;
  update public.order_items oi set refunded_quantity=oi.refunded_quantity+x.quantity
    from jsonb_to_recordset(p_items) as x(id uuid,quantity integer)
    where oi.id=x.id and oi.order_id=p_order_id;
  update public.orders set refunded_cents=refunded_cents+v_amount,fee_refunded=fee_refunded or p_include_fee where id=p_order_id;
  insert into public.refunds(order_id,request_id,request_hash,amount_cents,day,reason,items)
    values(p_order_id,p_request_id,p_request_hash,v_amount,v_day,p_reason,p_items) returning * into v_refund;
  insert into public.receipt_jobs(order_id,type,status,text,duplicate)
    values(p_order_id,'refund','simulated',replace(replace(p_receipt_text,'{{orderNumber}}',lpad(v_order.order_number::text,4,'0')),'{{refundAmount}}',to_char(v_amount/100.0,'FM999999990.00')),false);
  return jsonb_build_object('id',v_refund.id,'orderId',v_refund.order_id,'amount',v_refund.amount_cents,'day',v_refund.day,'createdAt',v_refund.created_at,'reason',v_refund.reason);
end;
$$;
revoke all on function public.cashier_refund_order(uuid,uuid,text,jsonb,boolean,text,uuid,text) from public,anon,authenticated;
grant execute on function public.cashier_refund_order(uuid,uuid,text,jsonb,boolean,text,uuid,text) to service_role;
