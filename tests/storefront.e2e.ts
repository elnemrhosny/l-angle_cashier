import { test, expect } from '@playwright/test';

const menu = [{
  id: 'cheese',
  category: 'burgers',
  kind: 'burger',
  name_fr: 'Cheese Burger',
  name_en: 'Cheese Burger',
  description_fr: 'Steak, cheddar, sauce burger',
  description_en: 'Steak, cheddar, burger sauce',
  price_cents: 650,
  recipe: ['Steak', 'cheddar', 'sauce burger'],
  options: {},
  is_available: true,
  sort_order: 1,
}];

test('a guest can reach card checkout and is invited to create an account afterward', async ({ page }) => {
  await page.addInitScript((menuPayload) => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/rest/v1/menu_items')) {
        return new Response(JSON.stringify(menuPayload), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/functions/v1/create-checkout-session')) {
        localStorage.setItem('test-checkout-payload', String(init?.body ?? '{}'));
        return new Response(JSON.stringify({ url: `${location.origin}/mock-stripe` }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return nativeFetch(input, init);
    };
  }, menu);
  await page.route('**/mock-stripe', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<h1>Mock Stripe Checkout</h1>',
  }));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Le goût des bonnes choses.' })).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter Cheese Burger', exact: true }).click();
  await page.getByRole('link', { name: 'Mon panier' }).click();
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible();
  await expect(page.getByText(/Vous pouvez commander sans créer de compte/)).toBeVisible();
  await page.getByLabel('Nom complet').fill('Camille Test');
  await page.getByLabel('Adresse e-mail').fill('camille@example.test');
  await page.getByLabel('Téléphone').fill('0612345678');
  await page.getByLabel('Adresse de livraison').fill('10 rue de la Paix, Angers');
  await page.getByRole('button', { name: /Passer au paiement/ }).click();

  await expect(page.getByRole('heading', { name: 'Mock Stripe Checkout' })).toBeVisible();
  const checkoutPayload = await page.evaluate(() => JSON.parse(localStorage.getItem('test-checkout-payload') ?? '{}')) as Record<string, unknown>;
  expect(checkoutPayload?.customer).toMatchObject({ email: 'camille@example.test', name: 'Camille Test' });
  expect(checkoutPayload?.saveCard).toBe(false);

  await page.goto('/account?payment=success');
  await expect(page.getByRole('heading', { name: 'Merci pour votre commande !' })).toBeVisible();
  await expect(page.getByLabel('Adresse e-mail')).toHaveValue('camille@example.test');
  await expect(page.getByText(/retrouver cette commande après confirmation/)).toBeVisible();
});

test('Google sign-in redirects back to the current site origin', async ({ page, baseURL }) => {
  let redirectTo = '';
  await page.route('**/auth/v1/authorize**', async (route) => {
    redirectTo = new URL(route.request().url()).searchParams.get('redirect_to') ?? '';
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<h1>Mock Google authorization</h1>',
    });
  });
  await page.goto('/account');
  await page.getByRole('button', { name: 'Continuer avec Google' }).click();
  await expect(page.getByRole('heading', { name: 'Mock Google authorization' })).toBeVisible();
  expect(redirectTo).toBe(`${baseURL}/`);
});
