# turbo-shop

An e-commerce monorepo: a Next.js storefront, a Next.js admin console, and the shared domain,
database and UI packages behind them. Built with Turborepo, pnpm workspaces and strict TypeScript.

- **Storefront** (`apps/web`, port 3100): catalog with categories, full-text search, sorting and
  pagination; product pages with live stock; a database-backed cart driven by server actions;
  promo codes; checkout with a fake card processor; order confirmation; email/password accounts
  (scrypt-hashed passwords, hashed session tokens in httpOnly cookies) with order history.
- **Admin** (`apps/admin`, port 3101): product CRUD, categories, inventory adjustments with an audit
  trail, order list/detail with status transitions (ship, deliver, cancel with restock, refund),
  and promotion management. Only users with the `admin` role can sign in.

Payments are simulated. Use card `4242 4242 4242 4242` (any future expiry, any CVC) to succeed and
`4000 0000 0000 0002` to be declined. Seeded logins: `admin@turbo-shop.test` / `admin-password`
(admin app) and `demo@turbo-shop.test` / `demo-password` (storefront).

## Architecture

```
apps/
  web/      Next.js 16 App Router storefront (server components + server actions)
  admin/    Next.js 16 App Router admin console
packages/
  core/     Pure domain logic, no I/O: money, pricing, promotions, tax, shipping,
            inventory reservation, order status machine, payment provider interface
  db/       Drizzle ORM schema + SQL migrations for Postgres, repositories,
            checkout service, seed script
  ui/       Shared React components (forms, tables, prices, badges, pagination)
  config/   Shared ESLint flat configs and tsconfig presets
e2e/        Playwright specs run against production builds of both apps
```

Dependency direction is `apps -> db -> core` and `apps -> ui -> core`. `core` has no runtime
dependencies and is the only place business rules live; the apps only parse input, call
repositories/services, and render.

Key domain decisions:

- **Money** is always an integer number of minor units plus a currency (`{ amount: 1999, currency: "USD" }`).
  Percentages are basis points. Splitting an amount across lines uses largest-remainder allocation
  so no cent is ever lost.
- **Promotions** support percentage, fixed amount, buy-X-get-Y (cheapest unit in each group is
  rewarded) and free shipping, targeted at the whole order, categories or products, with date
  windows, minimum subtotal and redemption limits. Stackable promotions compound in priority order;
  an `exclusive` promotion is never combined, and the engine picks whichever is worth more to the
  customer: the best exclusive alone or all stackables together. Rejected codes come back with a reason.
- **Tax** is resolved per destination (country, then region). US states add tax on top
  (some also tax shipping); DE/GB are VAT-inclusive, so the tax is reported but not added to the total.
- **Checkout** runs in three steps: (1) in one transaction, lock inventory rows `FOR UPDATE` in id
  order, price the cart, reserve stock and write a `pending_payment` order; (2) charge the card
  outside any transaction (idempotency key = order id); (3) commit the reservation and mark the
  order paid, or release it and mark `payment_failed`. Reservations that outlive a crashed checkout
  are released by `releaseExpiredReservations`. An integration test proves concurrent checkouts never oversell.
- **Packages are compiled** (`tsc` to `dist/`) so apps consume plain JS + `.d.ts`, which makes the
  Turborepo graph (`build` depends on `^build`) and its caching meaningful.

## Development

Requirements: Node 26 (see `.nvmrc`), pnpm 12 (pinned via `packageManager`; `corepack enable`
works), Docker for Postgres.

External services:

| Command                 | Needs                                                              |
| ----------------------- | ------------------------------------------------------------------ |
| lint, format, typecheck | nothing                                                            |
| `pnpm test`             | nothing                                                            |
| `pnpm test:integration` | Postgres on `localhost:5433` (database `turbo_shop_test`)          |
| `pnpm e2e`              | Postgres on `localhost:5433` (database `turbo_shop_e2e`), Chromium |
| `pnpm build`            | nothing (pages render at request time)                             |
| `pnpm dev`              | Postgres on `localhost:5433` (database `turbo_shop`)               |

Test databases are created and migrated automatically; integration tests truncate their database,
and e2e reseeds its own before each run, so they never touch the dev database.

### Setup

```sh
pnpm install --frozen-lockfile
pnpm db:up               # docker compose: Postgres 17 on host port 5433, waits until healthy
pnpm e2e:install         # Playwright Chromium (use `--with-deps` on fresh Linux hosts)
```

### Checks

```sh
pnpm lint                # ESLint (flat config) in every package
pnpm format:check        # Prettier
pnpm typecheck           # tsc --noEmit everywhere (apps run `next typegen` first)
pnpm test                # unit tests: vitest (core, db helpers, ui with Testing Library, app form logic)
pnpm test:integration    # db repositories + checkout service against real Postgres
pnpm build               # tsc for packages, `next build` for both apps
pnpm e2e                 # builds both apps, starts `next start` on 3100/3101, seeds turbo_shop_e2e, runs Playwright
```

Every command goes through Turborepo, so `^build` dependencies are built first and results are
cached in `.turbo/`. Environment variables that change results are declared per task in
`turbo.json` (`TEST_DATABASE_URL`, `E2E_DATABASE_URL`, `CI`).

### Running locally

```sh
pnpm db:seed             # migrate + load the demo catalog into turbo_shop (wipes existing data)
pnpm dev                 # storefront http://localhost:3100, admin http://localhost:3101
```

Other database commands: `pnpm db:migrate` (apply migrations), `pnpm db:down` (stop Postgres),
`pnpm --filter @turbo-shop/db generate` (create a migration after editing `packages/db/src/schema.ts`).

Environment variables (all optional, defaults shown):

| Variable            | Default                                                 | Used by                    |
| ------------------- | ------------------------------------------------------- | -------------------------- |
| `DATABASE_URL`      | `postgres://turbo:turbo@localhost:5433/turbo_shop`      | apps, migrate/seed scripts |
| `TEST_DATABASE_URL` | `postgres://turbo:turbo@localhost:5433/turbo_shop_test` | `test:integration`         |
| `E2E_DATABASE_URL`  | `postgres://turbo:turbo@localhost:5433/turbo_shop_e2e`  | `e2e`                      |

## License

MIT
