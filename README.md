# L’Angle 49

French-first restaurant website with customer ordering, Supabase authentication, and a staff cashier/admin portal. Supabase is the single source of truth for the menu, orders, settings, receipts, refunds and reports. Stripe Checkout handles customer card payments.

## Run locally

1. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable key.
2. Run `npm ci` and `npm run dev` with Node.js 24 or newer.
3. Open `http://127.0.0.1:5173` for the customer website or `/u49` for the hidden staff portal.

Sign in to `/u49` with a Supabase Auth account assigned the `admin` or `cashier` role in `app_metadata`. Admin access is available from inside the cashier portal using the admin account. The browser build does not use SQLite.

## Build and preview

```sh
npm run check
npm run build
npm test
npm run preview
```

Vercel serves the Vite build. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for its Preview and Production environments. Keep Stripe secrets in Supabase Edge Function secrets; never add them to a browser `VITE_` variable.

## Current capabilities

- Latest supplied menu in French and English, with persistent language selection.
- Guest checkout with online card payment, plus optional email/Google accounts for order history, favorites, and multiple saved delivery addresses. A guest can create an account after ordering; verified matching email links their paid guest orders to the account.
- Optional save-card consent; Stripe stores card details and Supabase stores only the Stripe customer reference.
- Cashier counter sales, online order queue, order history, simulated customer/kitchen receipt jobs, refunds and sales reports from Supabase.
- Admin menu and settings edits saved centrally to Supabase and refreshed by the website and cashier.
- Cashier history limited to seven Paris calendar days; admin reports can cover longer periods.

## Still needed before live service

- Add Stripe test/live secrets and a verified webhook in Supabase.
- Add the final Vercel domain and its preview pattern to Supabase Auth → URL Configuration → Redirect URLs; set the production domain as the Site URL and verify Google OAuth from the deployed site.
- Confirm and configure the fixed delivery fee.
- Replace the current low-resolution menu-derived food images with a licensed high-resolution photo set; the attempted Vercel image generation requires billing setup.
- Choose printer and drawer hardware before enabling physical output. Current tickets and drawer actions are explicitly simulated.
- Configure Supabase Auth redirect URLs for the final website domain and Vercel preview.

See [online ordering and payment setup](docs/online-orders-and-payments.md), [architecture](docs/architecture.md), and [business decisions](docs/decisions.md).
