import { authenticatedUser, corsHeaders, dbRequest, json } from './http.ts';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (request.method !== 'POST') return json({ message: 'Méthode non autorisée.' }, 405);
  try {
    const user = await authenticatedUser(request);
    if (!user?.id) return json({ message: 'Connectez-vous à votre compte.' }, 401);
    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
    if (!stripeSecret.startsWith('sk_')) return json({ message: 'Les cartes enregistrées seront disponibles après configuration de Stripe.' }, 503);
    const body = await request.json() as { action?: string; paymentMethodId?: string };
    const profiles = await dbRequest(`customer_payment_profiles?select=stripe_customer_id&user_id=eq.${user.id}&limit=1`) as { stripe_customer_id: string | null }[];
    const customerId = profiles[0]?.stripe_customer_id;
    if (!customerId) return json([]);
    const base = 'https://api.stripe.com/v1';
    if (body.action === 'remove') {
      if (!body.paymentMethodId || !/^pm_[A-Za-z0-9]+$/.test(body.paymentMethodId)) return json({ message: 'Carte invalide.' }, 400);
      const read = await fetch(`${base}/payment_methods/${body.paymentMethodId}`, { headers: { Authorization: `Bearer ${stripeSecret}` } });
      if (!read.ok) return json({ message: 'Cette carte n’est pas disponible.' }, 404);
      const method = await read.json() as { id: string; customer: string | null };
      if (method.customer !== customerId) return json({ message: 'Cette carte n’appartient pas à votre compte.' }, 403);
      const detached = await fetch(`${base}/payment_methods/${body.paymentMethodId}/detach`, {
        method: 'POST', headers: { Authorization: `Bearer ${stripeSecret}` },
      });
      if (!detached.ok) return json({ message: 'Stripe n’a pas pu retirer cette carte.' }, 502);
      return json({ ok: true });
    }
    if (body.action !== 'list') return json({ message: 'Action invalide.' }, 400);
    const query = new URLSearchParams({ customer: customerId, type: 'card', limit: '50' });
    const response = await fetch(`${base}/payment_methods?${query}`, { headers: { Authorization: `Bearer ${stripeSecret}` } });
    const result = await response.json() as { data?: { id: string; card?: { brand?: string; last4?: string; exp_month?: number; exp_year?: number } }[] };
    if (!response.ok) return json({ message: 'Impossible de charger les cartes enregistrées.' }, 502);
    return json((result.data ?? []).map((method) => ({
      id: method.id, brand: method.card?.brand ?? 'card', last4: method.card?.last4 ?? '••••',
      exp_month: method.card?.exp_month ?? 0, exp_year: method.card?.exp_year ?? 0,
    })));
  } catch (cause) {
    return json({ message: (cause as Error).message }, 500);
  }
});
