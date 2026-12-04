# Greenkeeper

Next.js 16, TypeScript, and SQLite. Requires Node 22+. Read `node_modules/next/dist/docs/` before using an unfamiliar Next.js 16 API. The failure is guessing an error-page prop: `src/app/error.tsx` takes `unstable_retry`.

## Setup

```bash
pnpm install
pnpm dev
```

Yard config, scripts, and backups: `README.md`.

## Verify

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Judgment

- The committed example yard stays a public stand-in. Keep street addresses, home coordinates, and private notes out of tracked files and out of issues. The failure is a commit or issue that names the owner's house. Public issues and pull requests live on GitHub at `ZoneMix/greenkeeper`, mirrored from Gitea `zonemix/greenkeeper`.
- New status UI needs an icon, words, and a cue besides color. Warnings use a dashed border. Controls stay keyboard-reachable, and a finished mutation is announced with `announce()`. The failure is an overdue day shown only as a red fill, or a save that changes the screen with no status text.
- Do not move `scheduled_date` because the forecast looks wet or dry. Weather copy is advice. The failure is a season plan that rewrites task dates from Open-Meteo.
- Product and season notes that are not already in the catalog: `.claude/skills/product-lookup/SKILL.md` and `.claude/skills/lawn-season/SKILL.md`.

Enforced by `tests/unit/repo-hygiene.test.ts`: pnpm only, `@playwright/test` at 1.63.0, `personal/` and `config/greenkeeper.config.json` gitignored.
Enforced by `tests/unit/migrations-additive.test.ts`: schema migrations do not drop or rename tables or columns.
Enforced by `tests/unit/boundaries.test.ts`: SQL stays in the data layer, routes use `handle()`, client components do not read today's clock.
Enforced by `tests/unit/a11y-invariants.test.ts`: reduced motion, dashed warnings, icon plus words on status, `aria-disabled` on busy buttons.
Enforced by `productCreateSchema`, `requireEligibleProduct`, and `listUnsafeProductsInUse`: organic and kid/pet-safe only, and in-use legacy unsafe rows are flagged rather than deleted (`tests/unit/validation.test.ts`, `tests/unit/unsafe-products.test.ts`, `tests/api/tasks.test.ts`).
