import { expect, test } from '@playwright/test';

let problems;
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // Losing the connection on purpose makes the browser log it; anything else is a fault.
  page.on('console', (m) => m.type() === 'error' && !/net::ERR_INTERNET_DISCONNECTED/.test(m.text()) && problems.push(m.text()));
});
test.afterEach(() => expect(problems).toEqual([]));

const demo = async (page) => {
  await page.goto('/');
  await page.getByTestId('demo').click();
  await expect(page.getByTestId('dashboard')).toBeVisible();
  await page.getByTestId('takeover-skip').click();
};
const art = (page) => page.locator('#cry img:not([hidden])');
const loaded = (locator) => expect.poll(() => locator.evaluate((i) => (i.complete ? i.naturalWidth : 0))).toBeGreaterThan(0);

test('offline: each failed attempt is sadder, up to the fourth, and success resets', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('demo')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await expect(page.getByTestId('offline-pill')).toBeVisible();
  await page.getByTestId('demo').click();

  const screen = page.getByTestId('error');
  const retry = page.locator('#error-primary');
  const lines = new Set();
  for (const [attempt, file] of [[1, 'shocked'], [2, 'sad-2'], [3, 'sad-3'], [4, 'sad-4'], [5, 'sad-4'], [6, 'sad-4']]) {
    if (attempt > 1) await retry.click();
    await expect(screen).toHaveAttribute('data-stage', String(Math.min(attempt, 4)));
    await expect(art(page)).toHaveCount(1);
    await expect(art(page)).toHaveAttribute('src', `/mascot/${file}.webp`);
    await loaded(art(page)); // fetched before the connection went
    await expect(retry).toBeEnabled();
    lines.add(await page.getByTestId('cry-line').textContent());
  }
  expect(lines.size).toBe(4);

  // A language change is not another attempt.
  await page.getByTestId('lang-toggle').click();
  await expect(screen).toHaveAttribute('data-stage', '4');
  await page.getByTestId('lang-toggle').click();

  await context.setOffline(false); // he tries again by himself
  await expect(page.getByTestId('demo')).toBeVisible();
  await expect(page.getByTestId('toast')).toContainText('never crying');
  await expect(page.getByTestId('offline-pill')).toBeHidden();

  await context.setOffline(true);
  await page.getByTestId('demo').click();
  await expect(screen).toHaveAttribute('data-stage', '1');
});

test('a missing sad drawing falls back to the surprised one', async ({ page }) => {
  await page.route('**/mascot/sad-*.webp', (route) => route.fulfill({ body: 'x', contentType: 'image/webp' }));
  await page.route('**/api/roasts*', (route) => route.fulfill({ json: {} }));
  await page.goto('/');
  await page.getByTestId('demo').click();
  await page.locator('#error-primary').click();
  await expect(page.getByTestId('error')).toHaveAttribute('data-stage', '2');
  await expect(art(page)).toHaveAttribute('src', '/mascot/shocked.webp');
});

test('likes throw bananas, he types before answering, and runs out', async ({ page }) => {
  await demo(page);
  const post = page.getByTestId('post').first();
  await post.getByTestId('like').click();
  await expect(page.locator('.fx-banana').first()).toBeAttached();
  await expect(page.locator('.fx')).toHaveCount(0); // nothing left behind

  await post.getByTestId('reply').first().click();
  await expect(post.getByTestId('typing')).toBeVisible();
  await expect(post.getByTestId('typing')).toHaveCount(0);
  await expect(post.locator('.comment').nth(2)).toBeVisible();
  while (await post.getByTestId('reply').count()) await post.getByTestId('reply').first().click();
  await expect(post.getByTestId('spent')).toBeVisible();
});

test('reduced motion: no bananas, no dots', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await demo(page);
  const post = page.getByTestId('post').first();
  await post.getByTestId('like').click();
  await post.getByTestId('reply').first().click();
  await expect(page.locator('.fx')).toHaveCount(0);
  await expect(post.getByTestId('typing')).toHaveCount(0);
});

test('poking him, the secret word and sending it to a friend', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await demo(page);
  await page.getByTestId('poke').click();
  await expect(page.getByTestId('toast')).toContainText('Do not touch');
  await page.getByTestId('invite-feed').click();
  await expect(page.getByTestId('toast')).toContainText('Link copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(new URL(page.url()).origin);
  await page.keyboard.type('banana');
  await expect(page.locator('.fx-banana').first()).toBeAttached();
});

test('the tab calls you back, and the skip link stays on his profile', async ({ page }) => {
  await demo(page);
  const hide = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await expect(page).toHaveTitle(/Come back/);
  await hide(false);
  await expect(page).toHaveTitle(/HEVY PET/);
  await page.getByTestId('nav-profile').click();
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('profile-page')).toBeVisible();
});

test('it reads as theft, asks you back, and a shared picture carries the address', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (data) => { window.shared = { text: data.text, url: data.url, files: data.files.length }; };
  });
  await demo(page);
  await expect(page.getByTestId('stolen-stamp')).toBeVisible();
  await expect(page.getByTestId('feed-hook')).toBeVisible();
  await page.getByTestId('share-open').click();
  await page.locator('#share-native').click();
  await expect.poll(() => page.evaluate(() => window.shared)).toEqual({ text: expect.any(String), url: `${new URL(page.url()).origin}/`, files: 1 });
});

test('after a quiet half minute he peeks in, once', async ({ page }) => {
  await page.clock.install();
  await demo(page);
  await page.clock.fastForward(31_000);
  await page.getByTestId('peek').click();
  await expect(page.getByTestId('toast')).toContainText('taken your account back');
  await page.clock.fastForward(60_000);
  await expect(page.getByTestId('peek')).toHaveCount(0);
});

test('pulling the feed down checks again', async ({ page }) => {
  await demo(page);
  await page.evaluate(() => scrollTo(0, 0));
  const request = page.waitForRequest('**/api/roasts*');
  await page.evaluate(() => {
    const fire = (type, y) => {
      const touches = type === 'touchend' ? [] : [new Touch({ identifier: 1, target: document.body, clientX: 100, clientY: y })];
      dispatchEvent(new TouchEvent(type, { touches, bubbles: true }));
    };
    if (typeof Touch !== 'function') return;
    fire('touchstart', 100);
    fire('touchmove', 300);
    fire('touchend', 300);
  }).catch(() => {});
  if (test.info().project.name === 'mobile') await request;
  else request.catch(() => {});
});
