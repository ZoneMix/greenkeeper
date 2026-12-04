import { describe, expect, it } from 'vitest';
import { isUseClient, listRepoFiles, readRepoFile, stripJsComments } from '../helpers/source-scan';

const SQL_ALLOW_PREFIXES = ['src/server/repositories/', 'src/server/db/'] as const;
const SQL_ALLOW_FILES = new Set(['src/server/weather/cache.ts', 'src/server/services/seed.ts']);
const CLIENT_CLOCK_EXCEPTIONS = new Set(['src/hooks/useToday.ts']);

// Statement shapes, not the word "select": HTML <select>, CSS `select`, and
// product names like "Select Cut" must not count as SQL.
const SQL_STATEMENT = new RegExp(
  [
    String.raw`\bSELECT\s+(?:\*|DISTINCT\b|EXISTS\b|ALL\b)`,
    String.raw`\bSELECT\b[^;]{0,120}?\bFROM\b`,
    String.raw`\bINSERT\s+INTO\b`,
    String.raw`\bUPDATE\s+[A-Za-z_]\w*\s+SET\b`,
    String.raw`\bDELETE\s+FROM\b`,
    String.raw`\bCREATE\s+(?:TABLE|INDEX|UNIQUE)\b`,
    String.raw`\bALTER\s+TABLE\b`,
    String.raw`\bDROP\s+(?:TABLE|COLUMN|INDEX)\b`,
    String.raw`\bVACUUM\s+INTO\b`,
  ].join('|'),
  'i',
);
const SQL_CALL = /\bdb\.(prepare|exec)\s*\(/;
const ZERO_ARG_DATE = /new\s+Date\s*\(\s*\)/;
const TODAY_CALL = /todayIso\s*\(/;

function allowsSql(rel: string): boolean {
  return SQL_ALLOW_PREFIXES.some((prefix) => rel.startsWith(prefix)) || SQL_ALLOW_FILES.has(rel);
}

function sourceFiles(): readonly string[] {
  return listRepoFiles('src').filter((rel) => rel.endsWith('.ts') || rel.endsWith('.tsx'));
}

describe('SQL stays in the data layer', () => {
  it('sees SQL in a repository, so an empty scanner cannot pass', () => {
    const code = stripJsComments(readRepoFile('src/server/repositories/products.ts'));
    expect(code).toMatch(SQL_STATEMENT);
  });

  it('keeps SQL statements and db.prepare / db.exec out of routes, services, and client code', () => {
    const offenders = sourceFiles().flatMap((rel) => {
      if (allowsSql(rel)) return [];
      const code = stripJsComments(readRepoFile(rel));
      const hit = [SQL_STATEMENT, SQL_CALL].find((pattern) => pattern.test(code));
      return hit ? [`${rel} matches ${hit.source}`] : [];
    });
    expect(offenders).toEqual([]);
  });
});

describe('route handlers', () => {
  it('wraps every API route in handle() and does not parse JSON by hand', () => {
    const routes = sourceFiles().filter((rel) => rel.startsWith('src/app/api/') && rel.endsWith('/route.ts'));
    expect(routes.length).toBeGreaterThan(0);
    for (const rel of routes) {
      const source = readRepoFile(rel);
      expect(source, rel).toMatch(/from '@\/server\/http\/handler'/);
      expect(source, rel).toMatch(/\bhandle\s*\(/);
      expect(source, rel).not.toMatch(/request\.json\s*\(/);
    }
  });
});

describe('client dates', () => {
  it('does not read the clock with new Date() or todayIso() in client components', () => {
    const offenders = sourceFiles().flatMap((rel) => {
      const source = readRepoFile(rel);
      if (!isUseClient(source) || CLIENT_CLOCK_EXCEPTIONS.has(rel)) return [];
      const code = stripJsComments(source);
      const hit = [ZERO_ARG_DATE, TODAY_CALL].find((pattern) => pattern.test(code));
      return hit ? [`${rel} matches ${hit.source}`] : [];
    });
    expect(offenders).toEqual([]);
  });
});
