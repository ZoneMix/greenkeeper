---
name: product-lookup
description: Use when recommending a lawn product to add to Greenkeeper. New products must pass productCreateSchema.
---

# Product lookup

Enforced by `productCreateSchema` (`tests/unit/validation.test.ts`): `organic` and `kid_safe` must be true. The starter list is `PRODUCT_CATALOG` in `src/server/catalog/products.ts`. Match an existing catalog row before adding a name.

Judgment: suggest only organic or naturally derived products with no re-entry period over 2 hours, for a zone 4b cool-season lawn (Kentucky bluegrass, perennial ryegrass, fine fescue, or white clover). Iron-based weed control is acceptable once the spray is dry. The failure is a synthetic weed-and-feed, a product that needs a long re-entry wait, or coated seed whose coating carries synthetic fertilizer. Use the rate printed on the label. Shopping math uses `coverage_sqft` on the catalog row.
