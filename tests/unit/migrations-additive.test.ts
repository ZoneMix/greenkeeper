import { describe, expect, it } from 'vitest';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '@/server/db/migrations';
import { readRepoFile, stripJsComments } from '../helpers/source-scan';

// Case-insensitive so `drop table` is caught. Comments are removed first, so the
// file header that says "never drop or rename" does not trip the check.
const DESTRUCTIVE_DDL = [
  /\bDROP\s+(TABLE|COLUMN|INDEX)\b/i,
  /\bRENAME\s+(COLUMN|TO)\b/i,
  /\bALTER\s+TABLE\s+["`\w]+\s+RENAME\b/i,
] as const;

describe('schema migrations stay additive', () => {
  it('does not drop or rename tables or columns in the migration source', () => {
    const code = stripJsComments(readRepoFile('src/server/db/migrations.ts'));
    for (const pattern of DESTRUCTIVE_DDL) {
      expect(code, pattern.source).not.toMatch(pattern);
    }
  });

  it('numbers migrations 1..n with no gaps or duplicates', () => {
    expect(MIGRATIONS.map((migration) => migration.version)).toEqual(MIGRATIONS.map((_, index) => index + 1));
    expect(LATEST_SCHEMA_VERSION).toBe(MIGRATIONS.length);
    expect(new Set(MIGRATIONS.map((migration) => migration.name)).size).toBe(MIGRATIONS.length);
  });
});
