# Implementation boundary

## Implemented operations

`bootstrap`, `admin.setup`, `admin.login`, `admin.logout`, `admin.touch`, `catalog.save`, `settings.save`, `orders.create`, `orders.list`, `orders.refund`, `tickets.list`, `tickets.reprint`, `drawer.open`, `reports.get`, `reports.pdf`.

All authoritative mutations run in `Service`, with Zod validation, price reconstruction from current catalog and integer cents. Checkout submits the price it displayed; a changed total is rejected before any sale/payment record is created. Submission and refund identifiers make retries idempotent. SQLite transactions bind orders and their two simulated jobs. Catalog edits do not rewrite historical lines.

The cashier seven-calendar-day limit is checked by the service for listing, tickets, refunds and reports, including PDF exports. The renderer alone never grants access. Admin passwords use scrypt with random salt, constant-time comparison, attempt throttling and a ten-minute session lifetime.

## Next hardware work

Select printer models/driver protocols and drawer voltage/pinout before adding a real adapter. Add durable jobs with queued/sending/confirmed/uncertain states and recovery semantics based on the actual printer's acknowledgement capability. A successful TCP write is not proof of physical printing. Keep the simulated adapter available for development.

Before production, decide how unpaid deliveries become collected payments. That addition must store collection timestamps independently of order creation, report receipts by collection date, and preserve cash/card method. Do not add a generic “mark paid” button until responsibility and collection workflow are agreed.

## Release work

Windows build/signing acceptance, secure update feed, startup/update/rollback validation, actual-device acceptance, merchant/tax receipt setup and the applicable French conformity route. No automatic backup service is planned. Do not use destructive database reset as an update or password recovery mechanism.
