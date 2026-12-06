# Application architecture

## Data flow

```text
Customer website ─┬─ Supabase Auth
                  ├─ Supabase menu, favorites, addresses, orders
                  └─ Supabase Edge Functions ─ Stripe Checkout / webhooks

Cashier portal ─── Supabase Auth ─ role-checked cashier-api ─┐
Admin portal ───── Supabase Auth ─ role-checked menu writes ─┴─ Supabase Postgres
Online checkout ─ Stripe webhook ───────────────────────────────┘
```

Supabase Postgres is authoritative for shared menu items, restaurant settings, customer orders, counter orders, order-line snapshots, cashier receipts and refunds. Supabase Realtime is not required for correctness: the customer menu and online queue refresh periodically. The cashier requires an internet connection to read or write shared records; there is no local SQLite fallback.

The customer browser uses only the Supabase publishable key. Staff operations use Edge Functions that validate the Supabase Auth user and the `app_metadata.role` claim, then perform privileged writes server-side. Only an `admin` role may edit the menu or restaurant settings; `admin` and `cashier` can process sales and refunds. Card numbers and CVC never enter the app or database; Stripe stores payment methods and Supabase holds only the Stripe customer ID.

Counter order creation and its two simulated receipt jobs are committed in one Postgres function. Online order confirmation and its two receipt jobs are also atomic. Refund writes and receipt creation use a separate atomic database function. Order lines preserve their names, prices and customization details so later menu changes do not rewrite past orders.

## Hosting and access

- Vite builds a static website for Vercel.
- `/` is the customer storefront; `/u49` opens the staff portal. This obscures the portal route but is not authorization; Supabase role checks protect every staff operation.
- Supabase handles account sessions and Google/email sign-in.
- Stripe Checkout handles online card payments. A verified Stripe webhook updates payment state.
- Receipt output and drawer opening remain simulations until the actual devices and protocols are selected.

## Date and reporting rules

Business dates use `Europe/Paris` and end at local midnight. Cashier history and reports are restricted to the latest seven calendar days. Admin reports can use longer periods with payment method and order channel filters.
