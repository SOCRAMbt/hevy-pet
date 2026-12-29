import { expect, test } from '@playwright/test';

let problems;
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text()) && problems.push(m.text()));
});
test.afterEach(() => expect(problems).toEqual([]));

const demo = async (page) => {
  await page.goto('/');
  await page.getByTestId('demo').click();
  await expect(page.getByTestId('dashboard')).toBeVisible();
};
const noOverflow = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('landing: mascot, connect, demo, privacy', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('connect')).toBeVisible();
  await expect(page.getByTestId('demo')).toBeVisible();
  await noOverflow(page);
  await page.getByTestId('privacy-link').first().click();
  await expect(page).toHaveURL(/privacy/);
});

test('OAuth connect, dashboard with evidence, disconnect', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('dashboard')).toBeVisible();
  await expect(page.getByTestId('roast-text')).not.toBeEmpty();
  await expect(page.getByTestId('evidence')).not.toBeEmpty();
  await expect(page.getByTestId('demo-badge')).toBeHidden();
  await page.getByTestId('disconnect').click();
  await page.getByRole('dialog').getByRole('button', { name: /disconnect|yes|desconectar|s[ií]/i }).click();
  await expect(page.getByTestId('connect')).toBeVisible();
  expect((await page.request.get('/api/roasts')).status()).toBe(401);
});

test('demo: roast rotates, mascot renders, language switches', async ({ page }) => {
  await demo(page);
  await expect(page.getByTestId('demo-badge')).toBeVisible();
  const roast = page.getByTestId('roast-text');
  const first = await roast.textContent();
  await page.getByTestId('next-roast').click();
  await expect(roast).not.toHaveText(first);
  const image = page.getByTestId('mascot').first();
  await expect.poll(() => image.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  const english = await roast.textContent();
  await page.getByTestId('lang-toggle').click();
  await expect(roast).not.toHaveText(english);
  await noOverflow(page);
});

test('share: preview then explicit PNG export', async ({ page }) => {
  await demo(page);
  await page.getByTestId('share-open').click();
  await expect(page.getByTestId('share-canvas')).toBeVisible();
  expect(await page.getByTestId('share-canvas').evaluate((c) => [c.width, c.height])).toEqual([1080, 1350]);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
});

test('empty history', async ({ page }) => {
  await page.route('**/api/demo', (route) => route.continue({ postData: JSON.stringify({ scenario: 'empty' }) }));
  await page.goto('/');
  await page.getByTestId('demo').click();
  await expect(page.getByTestId('empty')).toBeVisible();
});

test('loading then API error with a way out', async ({ page }) => {
  await page.route('**/api/roasts*', async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.fulfill({ status: 502, json: { error: 'hevy_unavailable' } });
  });
  await page.goto('/');
  await page.getByTestId('demo').click();
  await expect(page.getByTestId('loading')).toBeVisible();
  await expect(page.getByTestId('error')).toBeVisible();
  await expect(page.getByTestId('error').getByRole('button').first()).toBeEnabled();
});

test('OAuth denial is explained', async ({ page }) => {
  await page.goto('/?error=access_denied');
  await expect(page.getByTestId('error')).toBeVisible();
});

test('security headers and no traversal', async ({ request }) => {
  const res = await request.get('/');
  expect(res.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
  expect((await request.get('/..%2f..%2fpackage.json')).status()).toBeGreaterThanOrEqual(400);
  expect((await request.post('/api/disconnect')).status()).toBe(403);
});
