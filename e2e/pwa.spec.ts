// Runs against a production build (see playwright.config.ts): the service worker is
// never registered by `next dev`.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/** Loads a page, waits for the worker, then reloads so the page and its reads go through it. */
async function loadControlled(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** Waits until the worker has saved a read, so going offline straight after is safe. */
async function waitForSaved(page: Page, url: string): Promise<void> {
  await expect
    .poll(() => page.evaluate(async (target) => (await caches.match(target)) !== undefined, url), { timeout: 10_000 })
    .toBe(true);
}

test('manifest, icons and install metadata are linked and complete', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /^\/manifest\.webmanifest/);
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute('content', '#f6f0e4');
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute('content', '#1a1511');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'GreenKeeper');
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'default');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('sizes', '180x180');

  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: '/',
    name: 'GreenKeeper',
    short_name: 'GreenKeeper',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f6f0e4',
    theme_color: '#f6f0e4',
  });
  const icons: ReadonlyArray<{ src: string; sizes: string; purpose?: string }> = manifest.icons;
  expect(icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
  for (const icon of icons) {
    const file = await request.get(icon.src);
    expect(file.ok(), icon.src).toBe(true);
    expect(file.headers()['content-type']).toBe('image/png');
  }
});

test('the service worker is served fresh and controls the page after a reload', async ({ page, request }) => {
  const script = await request.get('/sw.js');
  expect(script.ok()).toBe(true);
  expect(script.headers()['cache-control']).toBe('no-cache');
  expect(script.headers()['service-worker-allowed']).toBe('/');
  expect(script.headers()['x-content-type-options']).toBe('nosniff');

  await loadControlled(page);
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(new URL(scope).pathname).toBe('/');
  const cacheNames = await page.evaluate(() => caches.keys());
  expect(cacheNames.some((name) => name.startsWith('gk-shell-'))).toBe(true);
});

async function installabilityErrors(page: Page): Promise<ReadonlyArray<string>> {
  const cdp = await page.context().newCDPSession(page);
  const result = await cdp.send('Page.getInstallabilityErrors');
  await cdp.detach();
  return result.installabilityErrors.map((error) => error.errorId);
}

test('Chrome finds nothing blocking installation', async ({ playwright, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'pwa-desktop', 'CDP installability check runs on desktop Chromium only');
  // The headless shell answers [] for any page, and normal test contexts are incognito
  // (which blocks installing), so this uses full Chromium with a throwaway profile.
  const context = await playwright.chromium.launchPersistentContext(testInfo.outputPath('profile'), {
    channel: 'chromium',
    baseURL,
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    // Control: a page with no manifest must be reported, or the check proves nothing.
    await page.goto('/api/health');
    expect(await installabilityErrors(page)).toContain('no-manifest');

    await loadControlled(page);
    expect(await installabilityErrors(page)).toEqual([]);
  } finally {
    await context.close();
  }
});

test('offline: visited pages show saved data, other pages show the offline page, writes fail clearly', async ({ page, context }) => {
  // Failed requests are expected offline; script errors and hydration mismatches are not
  // (the offline page is served at other addresses, such as /settings).
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydrat|did not match/i.test(message.text())) problems.push(message.text());
  });
  await loadControlled(page);
  await expect(page.getByRole('heading', { name: 'Next up' })).toBeVisible();
  await waitForSaved(page, '/api/dashboard');
  // Online, the server's own "unavailable" answer (weather is disabled here) passes straight through.
  await expect(page.getByRole('region', { name: 'Weather' })).toContainText('Weather is unavailable right now');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Next up' })).toBeVisible();
  await expect(page.getByText(/You're offline\. Showing saved data from/)).toBeVisible();
  await expect(page.locator('header.site').getByText('Offline', { exact: true })).toBeVisible();
  // The worker never serves a saved forecast; weather keeps its own server-side fallback.
  await expect(page.getByRole('region', { name: 'Weather' })).toContainText("You're offline and this hasn't been saved");

  // A write is never faked: the dialog says plainly that nothing was saved.
  await page.getByRole('button', { name: 'Add task' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill('Offline edge test');
  await dialog.getByRole('button', { name: 'Add task' }).click();
  await expect(dialog.getByRole('alert')).toContainText("You're offline, so this change was not saved.");
  await dialog.getByRole('button', { name: /close|cancel/i }).first().click();

  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: "You're offline" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByText(/Showing saved data/)).toBeHidden();
  expect(problems).toEqual([]);
});

test.describe('updates', () => {
  // The browser fetches worker updates itself, out of reach of page.route, so a new
  // deploy is simulated by changing the generated public/sw.js the server is serving.
  const SW_FILE = path.join(process.cwd(), 'public', 'sw.js');
  const UPDATE_TEXT = 'A new version of GreenKeeper is available.';
  let original = '';

  test.beforeEach(async () => {
    original = await readFile(SW_FILE, 'utf8');
  });

  test.afterEach(async () => {
    await writeFile(SW_FILE, original);
  });

  async function publishNewVersion(page: Page): Promise<void> {
    const next = original.replace(/const SW_VERSION = "([^"]+)";/, 'const SW_VERSION = "$1-next";');
    expect(next).not.toBe(original);
    await writeFile(SW_FILE, next);
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
  }

  test('a new version waits for the user, then the page reloads once into it', async ({ page }) => {
    await loadControlled(page);
    await waitForSaved(page, '/api/dashboard');
    let loads = 0;
    page.on('load', () => {
      loads += 1;
    });
    await publishNewVersion(page);

    const prompt = page.getByRole('status').filter({ hasText: UPDATE_TEXT });
    await expect(prompt).toBeVisible();
    // Nothing changes until the user asks: the new worker has precached, but it waits
    // and the old version's caches stay in use.
    const waitingState = await page.evaluate(async () => ({
      waiting: (await navigator.serviceWorker.ready).waiting?.state ?? null,
      oldCaches: (await caches.keys()).filter((name) => name.startsWith('gk-') && !name.endsWith('-next')).length,
    }));
    expect(waitingState).toEqual({ waiting: 'installed', oldCaches: 4 });
    expect(loads).toBe(0);

    await prompt.getByRole('button', { name: 'Reload' }).click();
    await expect.poll(() => loads).toBe(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText(UPDATE_TEXT)).toBeHidden();
    const names = await page.evaluate(() => caches.keys());
    expect(names.filter((name) => name.startsWith('gk-')).every((name) => name.endsWith('-next'))).toBe(true);
    await page.waitForTimeout(1_000);
    expect(loads).toBe(1);
  });

  test('the update prompt can be dismissed from the keyboard', async ({ page }) => {
    await loadControlled(page);
    await waitForSaved(page, '/api/dashboard');
    await publishNewVersion(page);
    const dismiss = page.getByRole('button', { name: 'Dismiss update notice' });
    await expect(dismiss).toBeVisible();
    await dismiss.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(UPDATE_TEXT)).toBeHidden();
    await expect(page.locator('#main')).toBeFocused();
  });
});

