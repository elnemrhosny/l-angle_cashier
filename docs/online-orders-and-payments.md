# Online ordering and payment setup

Supabase handles authentication and all application data. Stripe Checkout collects online card payments. A verified Stripe webhook marks the matching order paid in Supabase; the cashier then confirms it and atomically records the customer and kitchen receipt previews. The cashier and customer account read the same order row.

Customers may place a delivery order as guests; a valid email, name, phone number and delivery address are required. Every online order must be paid by card through Stripe Checkout. Cash on delivery is not offered. After payment, guests are encouraged to create an account. Once they verify and sign in with the same email, the claim function links their paid guest orders to their account so they can track them later.

Customers can also create an account with Google or email, review previous orders, save multiple delivery addresses, and choose whether to save a card for a later purchase. Saving is opt-in. Stripe stores the card details; the app stores only the associated Stripe customer ID. See [Stripe’s guide to saving payment details for future use](https://docs.stripe.com/payments/checkout/save-and-reuse?payment-ui=stripe-hosted).

The current supplied QR menu is seeded by `supabase/migrations/202612060002_seed_current_menu.sql`. Menu edits made by an admin are written to `menu_items` in Supabase; both the website and cashier refresh from that table. Supabase is also the only data store for counter orders, online orders, ticket previews, refunds, restaurant settings, saved addresses and report data.

## Supabase Edge Function secrets

Set these in Supabase **Edge Functions → Secrets**. Do not store Stripe secrets in Vercel or any `VITE_` browser variable.

| Secret | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | Stripe test secret key (`sk_test_…`) while testing |
| `STRIPE_WEBHOOK_SECRET` | Signing secret (`whsec_…`) for the Stripe webhook |
| `APP_URL` | Exact customer website origin |
| `DELIVERY_FEE_CENTS` | Confirmed fixed delivery fee in cents |

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the local `.env.local` and Vercel Preview/Production environment variables. Set `VITE_DELIVERY_FEE_CENTS` to the same fee before showing checkout totals. Checkout remains blocked while the fee is unset.

## Stripe webhook

Create a Stripe test-mode endpoint at:

`https://fkxhwcdgqqmlglyotyet.supabase.co/functions/v1/stripe-webhook`

Subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed`. Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

## Before live orders

- Configure Stripe test keys and a verified webhook, then test with Stripe test cards and a verified customer account.
- Confirm the delivery fee and add it to both the website and Supabase secrets.
- Set the Supabase Auth Site URL to `https://l-angel-tacos-preview.vercel.app`. Add `https://l-angel-tacos-preview.vercel.app/**` and `https://l-angel-tacos-preview-*-elnemr.vercel.app/**` to Redirect URLs; add `http://127.0.0.1:5173/**` for local development. Supabase documents the Vercel preview wildcard format in its [Redirect URLs guide](https://supabase.com/docs/guides/auth/redirect-urls).
- Set the Edge Function `APP_URL` secret to the production website origin before accepting real payments. Keep the admin and cashier roles in `app_metadata`.
- Choose the kitchen/customer printers and cash drawer before replacing the visible simulations with physical device output.
