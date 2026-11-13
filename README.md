# L’Angle 49 — Caisse locale

Working first version of the restaurant’s French cashier application. Windows is the deployment target. The application uses Electron, React, TypeScript and a local SQLite database. No cloud account or automatic backups are configured.

## Start

Install Node.js 24 LTS (or newer compatible LTS) and run from this folder:

```sh
npm ci
npm run dev:desktop
```

The postinstall downloads the Electron runtime for the current OS. For a browser-based local preview instead:

```sh
npm run dev
```

Open http://127.0.0.1:5173. This preview also uses real local SQLite, not browser storage.

For a built desktop app:

```sh
npm run build
npm start
```

On Windows, build the NSIS installer with `npm run dist:win`. Installer signing and Windows hardware acceptance remain release work; this repository is not a certified production cash register.

## First use

The app opens directly as the shared cashier account. Click **Administration** to create your administrator password (at least 10 characters). No default password is shipped. After initialization, this area requires the password. **Quitter l’administration** restores cashier permissions and preserves the basket.

There is no password reset flow yet. Keep the password safely; do not delete the database to reset credentials because that would also remove sales.

## Implemented

- Entire latest PDF food menu, including portions and bundles; earlier menu image is superseded.
- Burgers/sandwiches: crudités, default sauce, no sauce, or up to two additional sauces alongside the included recipe sauce.
- Tacos: 1–4 meat portions with repetitions, free unselected fries/fromagère, repeatable paid supplements, at most one gratiné.
- Assiettes: 1–3 meat portions, repeated meats, all four crudités selected, no sauce selector.
- Crêpes: included toppings individually removable at unchanged price.
- Pizza/family/signature removal requests via item instructions; all items print their instructions on both tickets. Child Cheese has no crudités/sauce selectors.
- Sur place / À emporter / Livraison, one payment method per order, manual card approval, cash received and change, prepayment before non-delivery kitchen submission.
- Required delivery contact fields; prepaid or unpaid delivery. Unknown delivery fee blocks submission until the admin configures it; it is never silently treated as zero.
- SQLite order/payment snapshots, idempotent submissions, durable simulated ticket jobs, manual drawer audit entries.
- Customer and kitchen ticket previews, duplicate tickets, full/partial item refunds with remaining-quantity checks, historical catalog snapshots.
- Cashier history restricted server-side to today plus the preceding six Paris calendar days. Admin has full history. Reports include date range, method/channel filters, sales, collections, unpaid orders, refunds and PDF export.
- Admin add/edit/archive/restore articles, recipes, prices, variants, sauce/meat lists, supplements, gratinés and fixed delivery fee.

## Deliberately pending

- **Physical printers and drawer:** adapters are simulated. Every ticket clearly says `SIMULATION — NON FISCAL`; every drawer action is explicitly simulated. No hardware API or false print-success claim is used.
- **Sauce names and delivery fee:** editable, initially empty/unknown. User must supply the real values. Automated tests use their own throwaway fixture settings only.
- **Collecting unpaid delivery payments:** the collection/confirmation procedure was deferred by the owner. These orders remain unpaid. There is deliberately no invented driver-account or collection workflow.
- **Automatic updates:** Electron updater support is wired, but inactive without an HTTPS distribution feed (`CAISSE_UPDATE_URL`) and a signed packaged build. Downloaded updates install only after ten minutes without cashier activity, an empty draft, no modal, and no in-flight service calls. Feed hosting, signing and Windows update verification are still required.
- **Production receipts and French cash-register compliance:** merchant/tax details, VAT rates, legal applicability, conformity documentation, immutable archival requirements and release acceptance must be established before actual restaurant operation.
- **Automatic backups:** intentionally not implemented. SQLite is local storage, not a backup. No data is uploaded.
- **Post-submission edits / unpaid cancellation / customer lookup / inventory:** not part of this initial implementation. Paid cancellations use full refunds; customer instructions are entered before submission.

## Data locations

- Electron: `caisse.sqlite` in Electron’s per-user `userData` directory (on Windows, under `%APPDATA%`).
- Browser preview: `.data/preview.sqlite` in this project.
- Tests: separate temporary databases. They never edit the preview or desktop databases.

Desktop and browser preview intentionally use different databases. Menu edits persist in each database; seed data is inserted only when a new database is created. WAL files may accompany SQLite while it is open. Basket state is kept during screen/admin switches, but unsaved baskets do not survive an application restart. Completed sales and simulated print jobs do.

## Architecture

`src/shared` holds types, menu seeds and schemas. `server` owns business validation, integer-cent totals, SQLite transactions, credentials, auditing, reports and receipt generation. In Electron, this service runs in a utility process; the sandboxed renderer reaches it through a narrow preload/IPC bridge. The main process validates the sending window, denies external navigation/popups and handles lifecycle/updates.

Vite exposes a loopback-only development RPC endpoint with same-origin and custom-header checks. It is not a deployable production web server. No public port or cloud backend is needed.

Cash/card collection and order channel are separate data. Paid orders and their two ticket jobs are committed atomically. A simulated ticket is not represented as physically printed. Device integration will need queued/sending/confirmed-or-uncertain states and a recovery process based on the chosen printer protocol.

## Validation

```sh
npm run check
npm test
npm run build
npm run test:e2e
```

Browser tests use `/usr/bin/google-chrome` on Linux. Set `PLAYWRIGHT_CHROME_PATH` to another Chrome executable, or install Playwright Chromium on other platforms. Every E2E run starts a clean temporary SQLite database. Test screenshots are in `test-results/`.

`tests/service.test.ts` verifies money, selection limits, retries, refunds, report permissions, credential handling, persistence and Paris date boundaries. Browser tests follow real UI → RPC → SQLite → receipt/report flows.

The dated PDF is the original plan. **`docs/decisions.md` contains the later confirmed decisions and takes precedence where that plan differs.**
