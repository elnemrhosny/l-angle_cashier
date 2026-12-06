# Current business decisions

The newest supplied menu PDF is the single menu and price source of truth until another is provided.

## Application and access

- Build one French-first, English-capable website; the customer store and staff portal are routes in the same deployment.
- Customer accounts use Supabase Auth with Google and email authentication.
- Staff sign in with Supabase Auth. Admin and cashier permissions come from `app_metadata.role`; the cashier portal is at `/u49`.
- Supabase is the only source of truth for menu, orders, settings, receipts, refunds, favorites and saved addresses. The cashier needs internet access.
- No local SQLite data store or automatic backup feature is used by the website.
- Customer language preference persists across reloads.

## Menu and customization

- All UI and tickets are in French by default; English is available. Prices are in EUR and business days use Europe/Paris.
- Burgers and sandwiches start with Oignons, Tomates and Salade; customers can remove any. Sauce choice supports default sauce, no sauce, or up to two extras alongside the default.
- Tacos allow 1–4 meat portions, repeated choices, up to two sauces, optional fries and sauce fromagère, multiple repeatable supplements, and at most one gratiné.
- Assiettes allow 1–3 meats and start with Oignons, Tomates, Salade and Betterave; any can be removed.
- Removing an included ingredient does not change the price. Other requests go in the receipt instructions.
- Sauce names and delivery fee remain unconfirmed.

## Orders and payments

- The cashier supports Sur place, À emporter and Livraison.
- A sale uses one method: cash or card. Cash records the tendered amount and change. Card payment is confirmed after the separate terminal approves it.
- Online delivery uses Stripe Checkout. The restaurant cashier receives the order in the online queue and confirms it before preparation.
- A customer can save multiple delivery addresses. Stripe can save a payment method only when the customer opts in; Supabase stores only the Stripe customer reference.
- Counter and confirmed online orders create customer and kitchen receipt records. Physical printer and drawer operations remain simulated until hardware is selected.
- Refunds can cover full orders or selected quantities and are stored with a simulated refund receipt.
- Cashier history shows the latest seven Paris calendar days. Admin reports can cover longer periods and filter by date, payment method and channel.

## Remaining production decisions

Confirm the delivery fee and sauce list, select printer/drawer hardware, configure Stripe and Supabase Auth redirects for the final domain, and replace the menu-derived low-resolution photos with licensed high-resolution images. Receipt output remains marked simulation until device integration and applicable French cash-register acceptance are complete.
