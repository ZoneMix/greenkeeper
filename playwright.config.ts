import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const DEV_PORT = 3478;
// The service worker only registers in production builds, so the PWA spec gets its own
// `next build` + `next start`, built into .next-e2e so it never disturbs .next.
const PROD_PORT = 3496;
const PROD_DIST_DIR = '.next-e2e';
// Throwaway databases per run; never ./data.
const RUN_DIR = path.join(os.tmpdir(), `greenkeeper-e2e-${Date.now()}`);
// Weather is off so the run needs no network.
const SERVER_ENV = { LAWN_WEATHER_DISABLED: '1' } as const;
const PWA_SPEC = /pwa\.spec\.ts$/;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', testIgnore: PWA_SPEC, use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${DEV_PORT}` } },
    { name: 'mobile', testIgnore: PWA_SPEC, use: { ...devices['Pixel 7'], baseURL: `http://localhost:${DEV_PORT}` } },
    { name: 'pwa-desktop', testMatch: PWA_SPEC, use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PROD_PORT}` } },
    { name: 'pwa-mobile', testMatch: PWA_SPEC, use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PROD_PORT}` } },
  ],
  webServer: [
    {
      command: `pnpm exec next dev -p ${DEV_PORT}`,
      url: `http://localhost:${DEV_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { ...SERVER_ENV, LAWN_DB_PATH: path.join(RUN_DIR, 'dev', 'lawn.db') },
    },
    {
      command: `pnpm run build && pnpm exec next start -p ${PROD_PORT}`,
      url: `http://localhost:${PROD_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        ...SERVER_ENV,
        NEXT_DIST_DIR: PROD_DIST_DIR,
        GK_SW_VERSION: `e2e-${Date.now()}`,
        LAWN_DB_PATH: path.join(RUN_DIR, 'prod', 'lawn.db'),
      },
    },
  ],
});
