# Architecture and Yard Config (Agent Reference)

## Yard Config Resolution

`config/resolve-yard-config.mjs` resolves one config file at build time (first found wins):
1. `$GREENKEEPER_CONFIG`
2. `personal/greenkeeper.config.json` (gitignored)
3. `config/greenkeeper.config.json` (gitignored)
4. `config/greenkeeper.example.json` (committed example)

`src/lib/domain/yard-config.ts` validates the loaded config on startup.

## Module Boundaries and Data Model

- `src/lib/domain/`: Isomorphic constants, types, Zod schemas, yard-local dates (`todayIso`), season math, schedule rules, and weather advice.
- `src/server/`: `database.ts` -> `db/` (`migrate.ts`, `migrations.ts`) -> `repositories/` (raw SQL) -> `services/` -> `http/`.
- `src/lib/api-client.ts`: Typed fetch wrapper used by all pages.
- `src/styles/`: Plain CSS tokens (`:root.dark`, `prefers-reduced-motion`, self-hosted `@fontsource-variable/*`).
- Tables: `schedule_tasks`, `products` (`product_id`), `inventory`, `shopping_list` (`source`, `inventory_id`), `lawn_settings`, `schema_migrations`, `app_meta`, `weather_cache`.
- Fresh DBs seed once (`app_meta.seed_version`; `season-template.ts` + `catalog/products.ts` + config `extra_products`). Use `POST /api/season/plan` to add template tasks for a year idempotently.
