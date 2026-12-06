export function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, stripe-signature',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders() });
}

export function serviceKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

export function caller(request: Request) {
  const bearer = request.headers.get('authorization') ?? '';
  const apiKey = request.headers.get('apikey') ?? '';
  return { bearer, apiKey };
}

export async function authenticatedUser(request: Request) {
  const { bearer, apiKey } = caller(request);
  const baseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  if (!baseUrl || !bearer.startsWith('Bearer ') || !apiKey) return null;
  const response = await fetch(`${baseUrl}/auth/v1/user`, {
    headers: { Authorization: bearer, apikey: apiKey },
  });
  if (!response.ok) return null;
  return await response.json() as {
    id: string;
    email?: string;
    email_confirmed_at?: string | null;
    app_metadata?: { role?: string };
  };
}

export async function dbRequest(path: string, init: RequestInit = {}) {
  const baseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const key = serviceKey();
  if (!baseUrl || !key) throw new Error('La clé serveur Supabase manque dans les secrets Edge Functions.');
  const headers = new Headers(init.headers);
  headers.set('apikey', key);
  headers.set('Authorization', `Bearer ${key}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, { ...init, headers });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${text.slice(0, 250)}`);
  return text ? JSON.parse(text) as unknown : null;
}
