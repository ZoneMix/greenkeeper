import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readRepoFile, ROOT } from '../helpers/source-scan';

const PLAYWRIGHT_VERSION = '1.63.0';
const GITIGNORE_ENTRIES = ['/personal/', '/config/greenkeeper.config.json'] as const;
const FORBIDDEN_LOCKFILES = ['package-lock.json', 'yarn.lock', 'npm-shrinkwrap.json'] as const;

function trackedFiles(): readonly string[] {
  return execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.length > 0);
}

describe('package manager', () => {
  it('uses pnpm, pins Playwright, and does not keep an npm or yarn lockfile', () => {
    const pkg = JSON.parse(readRepoFile('package.json')) as {
      readonly packageManager?: string;
      readonly devDependencies?: Readonly<Record<string, string>>;
    };
    expect(pkg.packageManager).toMatch(/^pnpm@\d/);
    expect(pkg.devDependencies?.['@playwright/test']).toBe(PLAYWRIGHT_VERSION);

    const tracked = trackedFiles();
    expect(tracked).toContain('pnpm-lock.yaml');
    for (const lockfile of FORBIDDEN_LOCKFILES) {
      expect(tracked, lockfile).not.toContain(lockfile);
      expect(fs.existsSync(path.join(ROOT, lockfile)), lockfile).toBe(false);
    }
  });
});

describe('personal yard data', () => {
  it('gitignores personal/ and the private yard config, and neither is tracked', () => {
    const lines = readRepoFile('.gitignore').split('\n');
    for (const entry of GITIGNORE_ENTRIES) expect(lines).toContain(entry);

    const tracked = trackedFiles();
    expect(tracked.some((file) => file === 'personal' || file.startsWith('personal/'))).toBe(false);
    expect(tracked).not.toContain('config/greenkeeper.config.json');
  });
});
