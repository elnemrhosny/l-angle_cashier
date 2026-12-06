import { authConfigured, getValidSession } from './auth';
import type { Product } from './shared/model';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export type WebOrderItem = {
  id: string;
  menu_item_id: string | null;
  name_snapshot: string;
  quantity: number;
  unit_price_cents: number;
  choices: Record<string, unknown>;
  instructions: string;
};

export type WebOrder = {
  id: string;
  order_number: number;
  source: 'counter' | 'online';
  status: string;
  channel: 'sur_place' | 'emporter' | 'livraison';
  payment_method: 'cash' | 'card' | null;
  payment_status: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  comment: string;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  locale: 'fr' | 'en';
  created_at: string;
  order_items: WebOrderItem[];
};

export type CustomerAddress = {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  address: string;
  postal_code: string;
  city: string;
  is_default: boolean;
  created_at: string;
};
export type SavedCard = { id: string; brand: string; last4: string; exp_month: number; exp_year: number };

async function authorizedFetch(path: string, init: RequestInit = {}) {
  if (!authConfigured || !supabaseUrl || !publishableKey) {
    throw new Error('La connexion à Supabase n’est pas configurée.');
  }
  const session = await getValidSession();
  if (!session?.access_token) throw new Error('Connectez-vous pour continuer.');
  const headers = new Headers(init.headers);
  headers.set('apikey', publishableKey);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${supabaseUrl}${path}`, { ...init, headers });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message: unknown }).message)
        : typeof data === 'string'
          ? data
          : 'La requête a échoué.';
    throw new Error(message);
  }
  return data;
}

async function publicFunctionFetch(path: string, body: unknown) {
  if (!authConfigured || !supabaseUrl || !publishableKey) {
    throw new Error('La connexion à Supabase n’est pas configurée.');
  }
  const session = await getValidSession();
  const headers = new Headers({ apikey: publishableKey, 'Content-Type': 'application/json' });
  if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
  const response = await fetch(`${supabaseUrl}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await response.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'message' in data
      ? String((data as { message: unknown }).message)
      : typeof data === 'string' ? data : 'La requête a échoué.';
    throw new Error(message);
  }
  return data;
}

export async function getFavoriteIds(userId: string): Promise<string[]> {
  const query = new URLSearchParams({ select: 'menu_item_id', user_id: `eq.${userId}` });
  const rows = (await authorizedFetch(`/rest/v1/favorites?${query}`)) as {
    menu_item_id: string;
  }[];
  return rows.map((row) => row.menu_item_id);
}

export async function addFavorite(userId: string, productId: string) {
  await authorizedFetch('/rest/v1/favorites?on_conflict=user_id,menu_item_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, menu_item_id: productId }),
  });
}

export async function removeFavorite(userId: string, productId: string) {
  const query = new URLSearchParams({ user_id: `eq.${userId}`, menu_item_id: `eq.${productId}` });
  await authorizedFetch(`/rest/v1/favorites?${query}`, { method: 'DELETE' });
}

export async function getCustomerOrders(userId: string): Promise<WebOrder[]> {
  const query = new URLSearchParams({
    select: '*,order_items(*)',
    user_id: `eq.${userId}`,
    order: 'created_at.desc',
    limit: '40',
  });
  return (await authorizedFetch(`/rest/v1/orders?${query}`)) as WebOrder[];
}

export async function getCustomerAddresses(userId: string): Promise<CustomerAddress[]> {
  const query = new URLSearchParams({
    select: '*', user_id: `eq.${userId}`, order: 'is_default.desc,created_at.desc', limit: '30',
  });
  return (await authorizedFetch(`/rest/v1/customer_addresses?${query}`)) as CustomerAddress[];
}

export async function saveCustomerAddress(input: {
  userId: string; id?: string; label: string; recipientName: string; phone: string;
  address: string; postalCode?: string; city?: string; isDefault: boolean;
}) {
  if (input.isDefault) {
    const query = new URLSearchParams({ user_id: `eq.${input.userId}`, is_default: 'eq.true' });
    await authorizedFetch(`/rest/v1/customer_addresses?${query}`, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ is_default: false }),
    });
  }
  const row = {
    user_id: input.userId, label: input.label.trim(), recipient_name: input.recipientName.trim(),
    phone: input.phone.trim(), address: input.address.trim(), postal_code: input.postalCode?.trim() ?? '',
    city: input.city?.trim() ?? 'Angers', is_default: input.isDefault,
  };
  if (input.id) {
    const query = new URLSearchParams({ id: `eq.${input.id}`, user_id: `eq.${input.userId}` });
    await authorizedFetch(`/rest/v1/customer_addresses?${query}`, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row),
    });
  } else {
    await authorizedFetch('/rest/v1/customer_addresses', {
      method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row),
    });
  }
}

export async function deleteCustomerAddress(userId: string, addressId: string) {
  const query = new URLSearchParams({ id: `eq.${addressId}`, user_id: `eq.${userId}` });
  await authorizedFetch(`/rest/v1/customer_addresses?${query}`, { method: 'DELETE' });
}

export async function getSavedCards(): Promise<SavedCard[]> {
  return (await authorizedFetch('/functions/v1/customer-payment-methods', {
    method: 'POST', body: JSON.stringify({ action: 'list' }),
  })) as SavedCard[];
}

export async function removeSavedCard(paymentMethodId: string) {
  await authorizedFetch('/functions/v1/customer-payment-methods', {
    method: 'POST', body: JSON.stringify({ action: 'remove', paymentMethodId }),
  });
}

export async function createCheckoutSession(input: {
  requestId: string;
  lines: { productId: string; quantity: number; variantId?: string }[];
  customer: { name: string; email: string; phone: string; address: string };
  comment: string;
  locale: 'fr' | 'en';
  saveCard: boolean;
}): Promise<{ url: string }> {
  return (await publicFunctionFetch('/functions/v1/create-checkout-session', input)) as { url: string };
}

export async function claimGuestOrders(): Promise<number> {
  const result = await authorizedFetch('/functions/v1/claim-guest-orders', {
    method: 'POST', body: JSON.stringify({}),
  }) as { claimed?: number };
  return result.claimed ?? 0;
}

export async function loadOnlineQueue(): Promise<WebOrder[]> {
  const query = new URLSearchParams({
    select: '*,order_items(*)',
    source: 'eq.online',
    channel: 'eq.livraison',
    status: 'in.(pending_payment,paid)',
    payment_status: 'in.(pending,paid)',
    order: 'created_at.asc',
    limit: '100',
  });
  return (await authorizedFetch(`/rest/v1/orders?${query}`)) as WebOrder[];
}

export async function confirmOnlineOrder(orderId: string) {
  return authorizedFetch('/functions/v1/confirm-online-order', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
}

export function staffSessionConfigured() {
  const session = localStorage.getItem('langle49-auth-session');
  if (!session) return false;
  try {
    const token = (JSON.parse(session) as { access_token?: string }).access_token;
    if (!token) return false;
    const encoded = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    if (!encoded) return false;
    const claims = JSON.parse(atob(encoded)) as { app_metadata?: { role?: string } };
    return ['admin', 'cashier'].includes(claims.app_metadata?.role ?? '');
  } catch {
    return false;
  }
}

export function productImage(product: Product) {
  const id = product.id.toLocaleLowerCase('fr');
  const byId: Record<string, string> = {
    cheese: 'Cheese.png', double: 'Bigmac.png', crousty: 'Crousty.png', chicken: 'Chicken.png',
    royal: 'Royal.png', vege: 'Vego.png', tacos: 'Tacos.png', signature: 'Le_49.png',
    's-chevre': 'Berliner.png', 's-kebab': 'Kebab.png', 's-raclette': 'Camembert.png',
    's-maxi': 'Maxi_Kebab.png', 's-feta': 'Mixup.png', 's-falafel': 'Vego.png',
    's-merguez': 'Merguez.png', 's-radical': 'Gladiator.png', libanais: 'Pizza.png',
    makloub: 'Pizza.png', baguette: 'Americain.png', panozzo: 'Pizza.png',
    'assiette-1': 'Assiette.png', 'assiette-2': 'Assiette.png', 'assiette-3': 'Assiette.png',
    'assiette-vegetarienne': 'Assiette.png', 'signature-assiette': 'Assiette.png',
    'crepe-normale': 'Nutella.png', 'crepe-speciale': 'Tarte.png', 'panini-nutella': 'Nutella.png',
    enfant: 'Enfant.png', wings: 'Wings.png', nuggets: 'Nuggets.png', camembert: 'Camembert.png',
    mozza: 'Mozza-sticks.png',
    'signature-sandwich': 'Le_49.png', 'salade-chevre': 'Salade.png', 'salade-pecheur': 'Salade.png', 'salade-cesar': 'Salade.png',
    cookie: 'Tarte.png', tiramisu: 'Tiramisu.png', muffin: 'Tarte.png', 'tarte-daim': 'Tarte.png',
    'couscous-vegetarien': 'Bowls.png', 'couscous-agneau': 'Assiette.png', 'couscous-poulet': 'Assiette.png', 'couscous-merguez': 'Assiette.png',
    'frites-petite': 'Frites_gratinees.png', 'frites-grande': 'Frites_gratinees.png', 'viande-petite': 'Kebab.png', 'viande-grande': 'Kebab.png',
    'panini-jambon': 'Panini.png', 'panini-chorizo': 'Panini.png', 'panini-hachee': 'Panini.png', 'panini-fromages': 'Panini.png', 'panini-curry': 'Panini.png',
    's-chicken-raclette': 'Chicken.png', 's-big-raclette': 'Maxi_Kebab.png',
  };
  const pizza = id.startsWith('pizza-');
  const categoryFallback: Record<string, string> = {
    pizzas: 'Pizza.png', tacos: 'Tacos.png', assiettes: 'Assiette.png', sandwichs: 'Kebab.png',
    signature: 'Le_49.png', famille: 'Pizza.png', paninis: 'Panini.png', crepes: 'Nutella.png',
    enfant: 'Enfant.png', salades: 'Salade.png', patisseries: 'Tarte.png', partager: 'Wings.png',
    couscous: 'Bowls.png', frites: 'Frites_gratinees.png', burgers: 'Cheese.png',
  };
  const filename = byId[id] ?? (pizza ? 'Pizza.png' : categoryFallback[product.category] ?? 'Cheese.png');
  return `/catalog/${filename}`;
}

export function productImageFallback(product: Product) {
  const url = productImage(product);
  return url === '/catalog/Cheese.png' ? '/catalog/Cheese.png' : url;
}
