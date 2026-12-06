import { authenticatedUser, corsHeaders, dbRequest, json } from '../_shared/http.ts';
import { receiptText, type ReceiptOrder } from '../_shared/receipt.ts';

function details(item: Record<string, unknown>) {
  if (Array.isArray(item.details) && item.details.length) return item.details.map(String);
  const choices = item.choices && typeof item.choices === 'object' && !Array.isArray(item.choices)
    ? item.choices as Record<string, unknown> : {};
  return Object.entries(choices)
    .filter(([, value]) => value !== null && value !== '' && value !== false && (!Array.isArray(value) || value.length > 0))
    .map(([key, value]) => `${key} : ${Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (request.method !== 'POST') return json({ message: 'Méthode non autorisée.' }, 405);
  try {
    const user = await authenticatedUser(request);
    if (!user) return json({ message: 'Connexion Supabase requise.' }, 401);
    const role = user.app_metadata?.role ?? '';
    if (!['admin', 'cashier'].includes(role)) return json({ message: 'Réservé à la caisse et à l’administration.' }, 403);
    const payload = await request.json() as { orderId?: string };
    if (!payload.orderId || !/^[0-9a-f-]{36}$/i.test(payload.orderId)) return json({ message: 'Identifiant de commande invalide.' }, 400);
    const query = new URLSearchParams({ select: '*,order_items(*)', id: `eq.${payload.orderId}`, limit: '1' });
    const rows = await dbRequest(`orders?${query}`) as Record<string, unknown>[];
    const order = rows[0];
    if (!order || order.source !== 'online' || order.channel !== 'livraison') return json({ message: 'Commande en ligne introuvable.' }, 404);
    if (!Array.isArray(order.order_items)) return json({ message: 'Les articles de cette commande sont indisponibles.' }, 500);
    const receiptOrder: ReceiptOrder = {
      number: String(order.order_number).padStart(4, '0'), createdAt: String(order.created_at),
      channel: 'livraison', source: 'online', onlineNumber: Number(order.order_number),
      comment: String(order.comment ?? ''), deliveryFee: Number(order.delivery_fee_cents), total: Number(order.total_cents),
      paymentStatus: 'paid', method: 'card', tendered: Number(order.total_cents),
      customer: { name: String(order.customer_name), phone: String(order.customer_phone ?? ''), address: String(order.delivery_address ?? '') },
      lines: order.order_items.map((item) => {
        const row = item as Record<string, unknown>;
        return { quantity: Number(row.quantity), name: String(row.name_snapshot), unitPrice: Number(row.unit_price_cents), details: details(row), note: String(row.instructions ?? '') };
      }),
    };
    const result = await dbRequest('rpc/cashier_confirm_online_order', {
      method: 'POST',
      body: JSON.stringify({
        p_order_id: payload.orderId, p_staff_id: user.id,
        p_customer_text: receiptText(receiptOrder, 'customer'),
        p_kitchen_text: receiptText(receiptOrder, 'kitchen'),
      }),
    });
    return json({ ok: true, result });
  } catch (cause) {
    return json({ message: (cause as Error).message }, 500);
  }
});
