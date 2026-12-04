import { afterEach, describe, expect, it } from 'vitest';
import { connect } from '@/server/db/connection';
import { migrate } from '@/server/db/migrate';
import type { Db } from '@/server/db/types';
import { findProductByName, listUnsafeProductsInUse } from '@/server/repositories/products';
import { getDashboard } from '@/server/services/dashboard';
import { seedDatabase } from '@/server/services/seed';

const open: Db[] = [];

function freshDb(): Db {
  const db = connect(':memory:');
  migrate(db);
  open.push(db);
  return db;
}

afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

describe('legacy unsafe products', () => {
  it('flags an in-use unsafe row and leaves it in the database', () => {
    const db = freshDb();
    db.exec(`
      INSERT INTO products (name, brand, category, kid_safe, organic)
        VALUES ('Weed and Feed', 'X', 'fertilizer', 0, 0);
      INSERT INTO products (name, brand, category, kid_safe, organic)
        VALUES ('Old Spray', 'X', 'other', 1, 0);
      INSERT INTO schedule_tasks (title, description, category, scheduled_date, product_id)
        VALUES ('Feed', '', 'fertilizer', '2026-05-03', 1);
    `);

    expect(listUnsafeProductsInUse(db).map((product) => product.name)).toEqual(['Weed and Feed']);
    expect(findProductByName(db, 'Old Spray')?.organic).toBe(false);

    expect(seedDatabase(db, '2026-05-01')).toBe('adopted-existing');
    expect(findProductByName(db, 'Weed and Feed')).toMatchObject({ organic: false, kid_safe: false });
    expect(getDashboard(db, '2026-05-01').unsafe_products).toEqual([
      expect.objectContaining({ name: 'Weed and Feed', organic: false, kid_safe: false }),
    ]);
  });
});
