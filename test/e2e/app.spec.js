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

// A fixed feed in the contract's shape, with hostile text where the user controls it.
const EVIL = '<img src=x onerror=alert(1)>';
const both = (text) => ({ en: text, es: `${text} (es)` });
const FIXTURE_POST = {
  id: 'fixture-1',
  title: `${EVIL} ${'Averylongworkoutname'.repeat(6)}`,
  startTime: new Date(Date.now() - 86_400_000).toISOString(),
  durationMin: 74,
  volumeKg: null,
  sets: 16,
  exercises: [{ title: EVIL, sets: 4 }, { title: 'Plank', sets: 1 }],
  moreExercises: 2,
  comment: both('Mine now.'),
  mood: 'proud',
  replies: [
    { id: 'r1', you: both('That was my workout.'), him: both('Prove it.') },
    { id: 'r2', you: both('Give it back.'), him: both('No.') },
  ],
};
const fixture = (page, patch) => page.route('**/api/roasts*', async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, json: { ...(await response.json()), ...patch } });
});

test('stolen post: untrusted text stays text, stats only when known', async ({ page }) => {
  await fixture(page, { you: EVIL, feed: [FIXTURE_POST] });
  await demo(page);
  const post = page.getByTestId('post');
  await expect(post).toHaveCount(1);
  await expect(post.locator('s')).toHaveText(EVIL);
  await expect(post.locator('img[src="x"]')).toHaveCount(0);
  await expect(post.getByRole('heading')).toContainText(EVIL);
  await expect(post.locator('dt')).toHaveText(['Duration', 'Sets']);
  await expect(post).toContainText('1h 14min');
  await expect(post).toContainText('1 set Plank');
  await expect(post).toContainText('and 2 more exercises');
  await noOverflow(page);
});

test('stolen post: replies get a comeback, likes toggle, both survive a language switch', async ({ page }) => {
  await fixture(page, { feed: [FIXTURE_POST] });
  await demo(page);
  const post = page.getByTestId('post');
  await post.getByRole('button', { name: 'That was my workout.' }).click();
  await expect(post).toContainText('Prove it.');
  await expect(post.getByTestId('reply')).toHaveCount(1);
  await expect(post.getByTestId('reply')).toBeFocused();
  await post.getByTestId('like').click();
  await expect(post.getByTestId('like')).toHaveAttribute('aria-pressed', 'true');
  await expect(post).toContainText('He expected that.');
  await page.getByTestId('lang-toggle').click();
  await expect(post).toContainText('Prove it. (es)');
  await expect(post.getByTestId('like')).toHaveAttribute('aria-pressed', 'true');
  await post.getByTestId('reply').click();
  await expect(post).toContainText('No. (es)');
  await expect(post.getByTestId('reply')).toHaveCount(0);
});

test('stolen post: share as 4:5 and 9:16 PNG', async ({ page }) => {
  await fixture(page, { you: 'marcos', feed: [FIXTURE_POST] });
  await demo(page);
  await page.getByTestId('post-share').click();
  const canvas = page.getByTestId('share-canvas');
  const size = () => canvas.evaluate((c) => [c.width, c.height]);
  await expect(page.getByTestId('share-download')).toBeEnabled();
  expect(await size()).toEqual([1080, 1350]);
  await page.getByTestId('format-story').click();
  await expect(page.getByTestId('share-download')).toBeEnabled();
  expect(await size()).toEqual([1080, 1920]);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  expect(download.suggestedFilename()).toBe('hevy-pet-story.png');
});

test('empty feed says so', async ({ page }) => {
  await fixture(page, { feed: [] });
  await demo(page);
  await expect(page.getByTestId('feed-note')).toBeVisible();
  await expect(page.getByTestId('post')).toHaveCount(0);
});

test('real demo feed renders in both languages', async ({ page }) => {
  await demo(page);
  const posts = page.getByTestId('post');
  await expect(posts.first()).toBeVisible();
  expect(await posts.count()).toBeLessThanOrEqual(10);
  await posts.first().getByTestId('reply').first().click();
  await expect(posts.first().locator('.comment')).toHaveCount(3);
  await page.getByTestId('lang-toggle').click();
  await expect(posts.first().locator('.who')).toContainText('GORILA');
  await noOverflow(page);
});

test('disconnect leaves nothing from the account in the page', async ({ page }) => {
  await fixture(page, { you: 'private-username', feed: [{ ...FIXTURE_POST, title: 'Private title' }] });
  await demo(page);
  await expect(page.getByTestId('post')).toContainText('Private title');
  const roast = await page.getByTestId('roast-text').textContent();
  const evidence = await page.getByTestId('evidence').textContent();
  await page.getByTestId('post-share').click();
  await expect(page.getByTestId('share-download')).toBeEnabled();
  await page.locator('#share-close').click();
  await page.getByTestId('disconnect').click();
  await page.locator('#disconnect-confirm').click();
  await expect(page.getByTestId('demo')).toBeVisible();
  const html = await page.content();
  for (const secret of ['private-username', 'Private title', roast, evidence]) expect(html).not.toContain(secret);
  for (const id of ['#feed', '#facts', '#count-workouts', '#pinned-who', '#profile-who', '#roast-text', '#evidence']) {
    await expect(page.locator(id)).toBeEmpty();
  }
  expect(await page.locator('#share-canvas').evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean))).toBe(false);
});

test('light look even when the system is dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(247, 249, 251)');
});
