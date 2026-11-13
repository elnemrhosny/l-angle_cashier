# Current business decisions

This record incorporates the one-by-one answers after the original PDF plan. The latest two-page menu PDF is the only menu/price authority.

## Station and access

- One Windows station, one shared cashier account, automatically signed in at startup.
- Password-protected Administration button; retain current basket. Return restores cashier permissions.
- Cashier can see all sales within today and the preceding six local calendar days, including PDF exports. Admin can see all periods.
- No shift opening/closing counts. Manual cash-drawer opening allowed and audited.
- SQLite on the cashier computer; no automatic backups for now.
- Automatic updates when not in use; distribution credentials/feed and signing are still pending.

## Menu and customization

- All UI and tickets in French. Amounts in EUR. Days end at midnight in Europe/Paris.
- Full latest PDF replaces the earlier JPEG, including taco pricing, signature recipe and extras.
- Tacos have 1–4 meat portions, no size choice. Repeated meat portions are allowed.
- Assiettes and signature sandwich use the same meat list. Signature fixed recipe includes escalope plus one chosen meat.
- Burgers and sandwiches have all Oignons / Tomates / Salade initially selected; any may be removed.
- Assiettes start with Oignons / Tomates / Salade / Betterave; no sauce-selection step.
- Sauce modes: recipe/default only; no sauce at all (removes included recipe sauce); or up to two additional sauces alongside recipe sauce. Sauce list pending and admin-editable.
- Taco fries and sauce fromagère both start unselected, and both are free when selected.
- Multiple supplement selections and quantities allowed; each unit adds 1.50 EUR. At most one gratiné adds 2.50 EUR.
- Removing included ingredients does not change price.
- Crêpes start with all printed toppings; each topping can be removed.
- Pizza and La Famille Pizza do not have ingredient-removal selectors. Signature fixed-recipe removals likewise use instructions.
- Every item has optional Instructions printed on both customer and kitchen tickets.
- Children’s Cheese does not offer the regular burger crudités/sauce selectors.

## Orders and payment

- Sur place, À emporter and Livraison. No table tracking or open table bills.
- Dine-in and takeaway must be paid before submission to the kitchen.
- Delivery supports prepaid and payment-on-delivery orders; name, phone and address required.
- One admin-configurable fixed delivery fee. Amount still pending, not assumed zero.
- Delivery collection confirmation responsibility/procedure remains pending.
- One payment method per order (cash OR card). No split payments or discounts.
- Cash amount received and change calculation. Card is manually confirmed after separate terminal approval.
- Paid orders automatically create customer and kitchen tickets. Unpaid delivery does too, with À payer à la livraison on the customer ticket.
- Cashier and admin can refund whole orders or individual items. Each correction is traceable; completed sales are not deleted.
- Reports export as PDF only. Date ranges and payment/channel filters; longer calendar periods for admin.

## Still unresolved before production

Sauce names; delivery fee amount; delivery collection procedure; exact hardware; installer signing/update hosting; merchant receipt details, VAT and applicable French cash-register conformity requirements. The first local version uses clearly marked hardware/ticket simulations, never invented live device integrations.
