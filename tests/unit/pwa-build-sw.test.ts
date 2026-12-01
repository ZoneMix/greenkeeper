import { readFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { MODULES, buildWorkerSource, deriveVersion, stripModule } from '../../scripts/build-sw.mjs';

const ROOT = path.resolve(__dirname, '../..');

async function realModules(): Promise<ReadonlyArray<{ file: string; source: string }>> {
  return Promise.all(MODULES.map(async (file) => ({ file, source: await readFile(path.join(ROOT, file), 'utf8') })));
}

describe('service worker build', () => {
  it('derives a cache-safe version from package version, commit and build time', () => {
    const now = new Date('2026-10-17T19:51:58.123Z');
    expect(deriveVersion({ pkgVersion: '1.0.0', sha: 'a986961', now })).toBe('1.0.0-a986961-20261017T195158Z');
    expect(deriveVersion({ pkgVersion: '1.0.0+beta/1', sha: null, now })).toBe('1.0.0_beta_1-nogit-20261017T195158Z');
  });

  it('compiles the worker into one classic script with the version inlined', async () => {
    const source = buildWorkerSource('test-v1', await realModules());
    expect(source).toContain('const SW_VERSION = "test-v1";');
    expect(source).not.toMatch(/^\s*(?:import|export)\b/m);
    // Runs as a classic script in a fake worker scope and registers every handler.
    const events: string[] = [];
    const scope = { addEventListener: (type: string) => events.push(type), location: { origin: 'https://lawn.example' } };
    vm.runInNewContext(source, { self: scope, URL, Headers, Response, Request, caches: {}, setTimeout, console });
    expect(events.sort()).toEqual(['activate', 'fetch', 'install', 'message']);
  });

  it('refuses imports from modules that are not inlined', () => {
    expect(() => stripModule('src/sw/worker.ts', "import { x } from '../lib/other';\nconsole.warn(x);\n", new Set())).toThrow(
      /not one of the inlined modules/,
    );
  });

  it('keeps a module whose imports were inlined earlier', () => {
    const code = stripModule(
      'src/lib/pwa/sw-routing.ts',
      "import { OFFLINE_URL } from './brand';\nexport const A: string = OFFLINE_URL;\n",
      new Set(['src/lib/pwa/brand.ts']),
    );
    expect(code).toBe('const A = OFFLINE_URL;');
  });
});
