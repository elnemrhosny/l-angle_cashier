import { authenticatedUser, corsHeaders, dbRequest, json } from './http.ts';

type CartInput = { productId: string; quantity: number; variantId?: string };
type MenuRow = { id: string; name_fr: string; price_cents: number; is_available: boolean; options: { variants?: { id: string; name: string; price: number }[] } };

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (request.method !== 'POST') return json({ message: 'Méthode non autorisée.' }, 405);
  try {
    const authorization = request.headers.get('authorization');
    const user = await authenticatedUser(request);
    if (authorization && !user) return json({ message: 'Votre session a expiré. Reconnectez-vous puis réessayez.' }, 401);
    if (user && (!user.email || !user.email_confirmed_at)) return json({ message: 'Vérifiez votre adresse e-mail avant de commander.' }, 403);
    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
    const appUrl = Deno.env.get('APP_URL') ?? '';
    const rawFee = Deno.env.get('DELIVERY_FEE_CENTS');
    if (!stripeSecret.startsWith('sk_')) return json({ message: 'Le paiement par carte attend la clé Stripe serveur.' }, 503);
    if (!/^https:\/\/[^/]+$/.test(appUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(appUrl)) return json({ message: 'Configurez APP_URL dans les secrets Supabase avec l’origine exacte du site.' }, 503);
    if (rawFee === undefined || !/^\d+$/.test(rawFee)) return json({ message: 'Configurez DELIVERY_FEE_CENTS dans les secrets Supabase.' }, 503);
    const deliveryFee = Number(rawFee);
    const body = await request.json() as {
      requestId?: string;
      lines?: CartInput[];
      customer?: { name?: string; email?: string; phone?: string; address?: string };
      comment?: string;
      locale?: string;
      saveCard?: boolean;
    };
    if (!body.requestId || !/^[0-9a-f-]{36}$/i.test(body.requestId)) return json({ message: 'Identifiant de paiement invalide.' }, 400);
    if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 60) return json({ message: 'Le panier est vide ou trop volumineux.' }, 400);
    const lines = body.lines;
    if (lines.some((line) => !line || typeof line.productId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(line.productId) || (line.variantId !== undefined && (typeof line.variantId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(line.variantId))) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99)) return json({ message: 'Le panier contient un article invalide.' }, 400);
    if (new Set(lines.map((line) => `${line.productId}:${line.variantId ?? ''}`)).size !== lines.length) return json({ message: 'Regroupez les quantités du même article et de la même option avant de payer.' }, 400);
    const customer = body.customer ?? {};
    const name = customer.name?.trim() ?? '';
    const email = (user?.email ?? customer.email ?? '').trim().toLowerCase();
    const phone = customer.phone?.trim() ?? '';
    const address = customer.address?.trim() ?? '';
    if (!name || name.length > 120 || !phone || phone.length > 40 || !address || address.length > 500) return json({ message: 'Le nom, le téléphone et l’adresse de livraison sont obligatoires.' }, 400);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ message: 'Saisissez une adresse e-mail valide pour recevoir la confirmation.' }, 400);
    const comment = (body.comment ?? '').trim();
    if (comment.length > 500) return json({ message: 'La consigne est trop longue.' }, 400);
    const locale = body.locale === 'en' ? 'en' : 'fr';
    const saveCard = Boolean(user) && body.saveCard === true;
    const stripeBase = 'https://api.stripe.com/v1';

    const existingRows = await dbRequest(`orders?select=id,total_cents,checkout_session_id,status&checkout_request_id=eq.${body.requestId}&limit=1`) as { id: string; total_cents: number; checkout_session_id: string | null; status: string }[];
    if (existingRows.length && existingRows[0].checkout_session_id) {
      const sessionResponse = await fetch(`${stripeBase}/checkout/sessions/${existingRows[0].checkout_session_id}`, { headers: { Authorization: `Bearer ${stripeSecret}` } });
      if (sessionResponse.ok) {
        const session = await sessionResponse.json() as { url?: string; status?: string };
        if (session.url && session.status === 'open') return json({ url: session.url });
      }
      return json({ message: 'Ce paiement a déjà été commencé. Consultez Mon compte ou videz puis recréez le panier.' }, 409);
    }
    if (existingRows.length) return json({ message: 'Une tentative précédente est en cours. Réessayez dans quelques instants.' }, 409);

    const idList = lines.map((line) => line.productId).join(',');
    const menuRows = await dbRequest(`menu_items?select=id,name_fr,price_cents,is_available,options&id=in.(${idList})&is_available=eq.true`) as MenuRow[];
    const menu = new Map(menuRows.map((row) => [row.id, row]));
    if (menu.size !== new Set(lines.map((line) => line.productId)).size) return json({ message: 'Un article du panier a changé ou n’est plus disponible. Actualisez la carte.' }, 409);
    const selectedVariants = new Map<string, { id: string; name: string; price: number } | undefined>();
    for (const line of lines) {
      const row = menu.get(line.productId)!;
      const variants = Array.isArray(row.options?.variants) ? row.options.variants : [];
      const variant = line.variantId
        ? variants.find((option) => option.id === line.variantId)
        : variants[0];
      if (line.variantId && !variant) return json({ message: 'Une option du panier n’est plus disponible. Actualisez la carte.' }, 409);
      if (variant && (!Number.isSafeInteger(variant.price) || variant.price < 0 || typeof variant.name !== 'string')) return json({ message: 'Une option du menu est mal configurée. Contactez le restaurant.' }, 409);
      selectedVariants.set(`${line.productId}:${line.variantId ?? ''}`, variant);
    }
    const unitPrice = (line: CartInput) => selectedVariants.get(`${line.productId}:${line.variantId ?? ''}`)?.price ?? menu.get(line.productId)!.price_cents;
    const subtotal = lines.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0);
    const total = subtotal + deliveryFee;
    if (total < 1 || total > 10000000) return json({ message: 'Le total de la commande est invalide.' }, 400);

    let stripeCustomerId = '';
    if (user) {
      const profiles = await dbRequest(`customer_payment_profiles?select=stripe_customer_id&user_id=eq.${user.id}&limit=1`) as { stripe_customer_id: string | null }[];
      stripeCustomerId = profiles[0]?.stripe_customer_id ?? '';
      if (!stripeCustomerId) {
        const customerForm = new URLSearchParams({ email, name, phone, 'metadata[supabase_user_id]': user.id });
        const customerResponse = await fetch(`${stripeBase}/customers`, {
          method: 'POST', headers: { Authorization: `Bearer ${stripeSecret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: customerForm,
        });
        const stripeCustomer = await customerResponse.json() as { id?: string; error?: { message?: string } };
        if (!customerResponse.ok || !stripeCustomer.id) return json({ message: stripeCustomer.error?.message ?? 'Stripe n’a pas pu créer votre profil de paiement.' }, 502);
        stripeCustomerId = stripeCustomer.id;
        await dbRequest('customer_payment_profiles?on_conflict=user_id', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ user_id: user.id, stripe_customer_id: stripeCustomerId, updated_at: new Date().toISOString() }),
        });
      }
    }

    const created = await dbRequest('orders?select=id,order_number', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        ...(user ? { user_id: user.id } : {}), status: 'pending_payment', channel: 'livraison', payment_method: 'card',
        payment_status: 'pending', customer_name: name, customer_email: email,
        customer_phone: phone, delivery_address: address, comment,
        subtotal_cents: subtotal, delivery_fee_cents: deliveryFee, total_cents: total,
        locale, source: 'online', checkout_request_id: body.requestId,
      }),
    }) as { id: string; order_number: number }[];
    const order = created[0];
    if (!order?.id) throw new Error('Supabase n’a pas créé la commande.');
    try {
      await dbRequest('order_items', {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(lines.map((line) => ({
          order_id: order.id, menu_item_id: line.productId,
          name_snapshot: menu.get(line.productId)!.name_fr,
          quantity: line.quantity, unit_price_cents: unitPrice(line),
          choices: selectedVariants.get(`${line.productId}:${line.variantId ?? ''}`)
            ? { variant: selectedVariants.get(`${line.productId}:${line.variantId ?? ''}`)!.name }
            : {}, instructions: '',
        }))),
      });
    } catch (cause) {
      await dbRequest(`orders?id=eq.${order.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled', payment_status: 'failed' }) });
      throw cause;
    }

    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('payment_method_types[0]', 'card');
    if (stripeCustomerId) {
      form.set('customer', stripeCustomerId);
      form.set('saved_payment_method_options[allow_redisplay_filters][0]', 'always');
      form.set('saved_payment_method_options[payment_method_remove]', 'enabled');
    } else {
      form.set('customer_email', email);
    }
    form.set('client_reference_id', order.id);
    form.set('metadata[order_id]', order.id);
    form.set('metadata[save_card]', saveCard ? 'true' : 'false');
    if (user) form.set('metadata[supabase_user_id]', user.id);
    if (saveCard) form.set('payment_intent_data[setup_future_usage]', 'off_session');
    form.set('success_url', `${appUrl}/account?payment=success&session_id={CHECKOUT_SESSION_ID}`);
    form.set('cancel_url', `${appUrl}/cart?payment=cancelled`);
    for (const [index, line] of lines.entries()) {
      const row = menu.get(line.productId)!;
      form.set(`line_items[${index}][price_data][currency]`, 'eur');
      form.set(`line_items[${index}][price_data][unit_amount]`, String(unitPrice(line)));
      const variant = selectedVariants.get(`${line.productId}:${line.variantId ?? ''}`);
      form.set(`line_items[${index}][price_data][product_data][name]`, variant ? `${row.name_fr} · ${variant.name}` : row.name_fr);
      form.set(`line_items[${index}][quantity]`, String(line.quantity));
    }
    if (deliveryFee > 0) {
      const index = lines.length;
      form.set(`line_items[${index}][price_data][currency]`, 'eur');
      form.set(`line_items[${index}][price_data][unit_amount]`, String(deliveryFee));
      form.set(`line_items[${index}][price_data][product_data][name]`, 'Livraison');
      form.set(`line_items[${index}][quantity]`, '1');
    }
    const stripeResponse = await fetch(`${stripeBase}/checkout/sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${stripeSecret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `langle49-${body.requestId}` },
      body: form,
    });
    const session = await stripeResponse.json() as { id?: string; url?: string; error?: { message?: string } };
    if (!stripeResponse.ok || !session.id || !session.url) {
      await dbRequest(`orders?id=eq.${order.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled', payment_status: 'failed' }) });
      return json({ message: session.error?.message ?? 'Stripe n’a pas pu ouvrir le paiement.' }, 502);
    }
    await dbRequest(`orders?id=eq.${order.id}`, { method: 'PATCH', body: JSON.stringify({ checkout_session_id: session.id }) });
    return json({ url: session.url });
  } catch (cause) {
    return json({ message: (cause as Error).message }, 500);
  }
});
