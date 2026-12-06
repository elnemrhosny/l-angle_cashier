import { authenticatedUser, corsHeaders, dbRequest, json } from './http.ts';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (request.method !== 'POST') return json({ message: 'Méthode non autorisée.' }, 405);
  try {
    const user = await authenticatedUser(request);
    if (!user?.id || !user.email || !user.email_confirmed_at) {
      return json({ message: 'Connectez-vous avec une adresse e-mail vérifiée.' }, 401);
    }
    const query = new URLSearchParams({
      select: 'id',
      user_id: 'is.null',
      source: 'eq.online',
      payment_status: 'eq.paid',
      customer_email: `eq.${user.email.trim().toLowerCase()}`,
    });
    const claimed = await dbRequest(`orders?${query}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ user_id: user.id }),
    }) as { id: string }[];
    return json({ claimed: claimed.length });
  } catch (cause) {
    return json({ message: (cause as Error).message }, 500);
  }
});
