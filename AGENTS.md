# Greenkeeper Agent Guide

Open-source Next.js 16 + TypeScript + SQLite organic lawn-care planner configured by a yard JSON file (MIT). Read `node_modules/next/dist/docs/` before using unfamiliar Next.js 16 APIs (for example, `error.tsx` uses `unstable_retry`).

## Context Pointers

- **Layering, yard config resolution, schema migrations, and seeding**: read `docs/agents/architecture.md`.
- **Human setup and yard config guide**: `README.md`, `docs/README.md`.
- **Issue tracking**: `docs/agents/issue-tracker.md`.

## Hard Invariants

- **Public repo hygiene**: Keep personal addresses, coordinates, and private notes strictly out of tracked files (`personal/` and `config/greenkeeper.config.json` stay gitignored).
- **Organic and kid/pet-safe only**: Enforce `organic = 1` and `kid_safe = 1` everywhere (`productCreateSchema`, `requireEligibleProduct`, shopping generator). Flag legacy unsafe rows rather than deleting them.
- **Layering**: `route handler -> service -> repository`. Keep routes thin; keep SQL in `src/server/repositories/`; validate inputs with strict Zod schemas (`src/lib/domain/schemas.ts`) and return errors through `AppError` / `handle()`.
- **Additive schema migrations only**: Never drop or rename columns on existing tables (`src/server/db/migrations.ts`). Add a fixture case in `tests/unit/migrations.test.ts` for every schema bump.
- **Accessibility**: Never convey state by color alone (pair icon + text + dashed warning borders). Keep controls keyboard-reachable, respect `prefers-reduced-motion`, use `aria-disabled` on busy buttons, and announce results via `announce()`.
- **pnpm only**: Use `pnpm` (no npm lockfile). Keep `@playwright/test` pinned to `1.63.0`. Use `useToday()` client-side instead of render-time dates.

## Verification

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

The pre-push hook runs the checks listed in `.githooks/pre-push`. Turn it on once per clone: `git config core.hooksPath .githooks`
