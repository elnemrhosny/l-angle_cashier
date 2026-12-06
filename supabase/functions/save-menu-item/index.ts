import { authenticatedUser, corsHeaders, dbRequest, json } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (request.method !== 'POST') return json({ message: 'Méthode non autorisée.' }, 405);
  try {
    const user = await authenticatedUser(request);
    if (!user) return json({ message: 'Connexion Supabase requise.' }, 401);
    if (user.app_metadata?.role !== 'admin') {
      return json({ message: 'Rôle administrateur requis pour modifier le menu.' }, 403);
    }
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message: 'Article invalide.' }, 400);
    const row = body as Record<string, unknown>;
    if (typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(row.id)) return json({ message: 'Identifiant d’article invalide.' }, 400);
    if (typeof row.name_fr !== 'string' || !row.name_fr.trim() || row.name_fr.length > 120) return json({ message: 'Nom d’article invalide.' }, 400);
    if (typeof row.price_cents !== 'number' || !Number.isInteger(row.price_cents) || row.price_cents < 0 || row.price_cents > 100000) return json({ message: 'Prix d’article invalide.' }, 400);
    const result = await dbRequest('menu_items?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    return json({ ok: true, result });
  } catch (cause) {
    return json({ message: (cause as Error).message }, 500);
  }
});
