import { dbRequest, json } from '../_shared/http.ts';

async function validSignature(raw: string, header: string, secret: string) {
  const values = header.split(',').map((item) => item.trim().split('='));
  const timestamp = values.find(([key]) => key === 't')?.[1] ?? '';
  const signatures = values.filter(([key]) => key === 'v1').map(([, value]) => value);
  const seconds = Number(timestamp);
  if (!seconds || Math.abs(Date.now() / 1000 - seconds) > 300 || !signatures.length) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const message = new TextEncoder().encode(`${timestamp}.${raw}`);
  for (const value of signatures) {
    if (!/^[a-f0-9]{64}$/i.test(value)) continue;
    const signature = Uint8Array.from(value.match(/.{2}/g)!, (byte) => Number.parseInt(byte, 16));
    if (await crypto.subtle.verify('HMAC', key, signature, message)) return true;
  }
  return false;
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { status: 200 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
  if (!secret.startsWith('whsec_')) return new Response('Webhook secret is not configured', { status: 503 });
  const raw = await request.text();
  if (!await validSignature(raw, request.headers.get('stripe-signature') ?? '', secret)) return new Response('Invalid Stripe signature', { status: 400 });
  try {
    const event = JSON.parse(raw) as { id: string; type: string; data?: { object?: Record<string, unknown> } };
    const session = event.data?.object as {
      id?: string; payment_status?: string; amount_total?: number;
      metadata?: { order_id?: string };
    } | undefined;
    const orderId = session?.metadata?.order_id;
    if (!session?.id || !orderId) return json({ received: true });
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      if (session.payment_status !== 'paid') return json({ received: true });
      const query = new URLSearchParams({ select: 'id,total_cents,checkout_session_id,payment_status', id: `eq.${orderId}`, source: 'eq.online', limit: '1' });
      const rows = await dbRequest(`orders?${query}`) as { id: string; total_cents: number; checkout_session_id: string | null; payment_status: string }[];
      const order = rows[0];
      if (!order) return new Response('Order not found', { status: 400 });
      if (!order.checkout_session_id) return new Response('Checkout session is not linked yet; retry the webhook', { status: 500 });
      if (order.checkout_session_id !== session.id || order.total_cents !== session.amount_total) return new Response('Order/payment mismatch', { status: 400 });
      if (order.payment_status !== 'paid') {
        const filter = new URLSearchParams({ id: `eq.${orderId}`, source: 'eq.online', status: 'eq.pending_payment', payment_status: 'eq.pending', checkout_session_id: `eq.${session.id}` });
        await dbRequest(`orders?${filter}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'paid', payment_status: 'paid', payment_method: 'card' }) });
      }
      return json({ received: true });
    }
    if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      const filter = new URLSearchParams({ id: `eq.${orderId}`, source: 'eq.online', status: 'eq.pending_payment', payment_status: 'eq.pending', checkout_session_id: `eq.${session.id}` });
      await dbRequest(`orders?${filter}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'cancelled', payment_status: 'failed' }) });
    }
    return json({ received: true });
  } catch (cause) {
    return new Response((cause as Error).message, { status: 500 });
  }
});
