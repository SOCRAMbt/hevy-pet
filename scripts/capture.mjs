// Records real screenshots and the trailer footage from the running app (demo data).
//   node scripts/capture.mjs   (needs the app on http://localhost:3000, or set CAPTURE_URL)
import { chromium, devices } from '@playwright/test';
import { rm } from 'node:fs/promises';

const base = process.env.CAPTURE_URL || 'http://localhost:3000';
const browser = await chromium.launch();

async function demo(page) {
  await page.goto(base);
  await page.getByTestId('demo').click();
  await page.getByTestId('dashboard').waitFor();
  await page.waitForTimeout(900);
}

const shots = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
await demo(shots);
await shots.screenshot({ path: 'docs/screenshots/1-dashboard.png' });
const post = shots.getByTestId('post').first();
if (await post.count()) {
  await post.getByTestId('reply').first().click();
  await post.evaluate((node) => node.scrollIntoView({ block: 'start' }));
} else {
  await shots.getByTestId('next-roast').click();
}
await shots.waitForTimeout(900);
await shots.screenshot({ path: 'docs/screenshots/2-roast-evidence.png' });
await (await post.count() ? post.getByTestId('post-share') : shots.getByTestId('share-open')).click();
await shots.getByTestId('share-download').and(shots.locator(':enabled')).waitFor();
await shots.screenshot({ path: 'docs/screenshots/3-share-card.png' });
await shots.close();

await rm('test-results/video', { recursive: true, force: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', recordVideo: { dir: 'test-results/video', size: { width: 1280, height: 720 } } });
const page = await context.newPage();
await page.goto(base);
await page.waitForTimeout(3000);
await page.getByTestId('demo').click();
await page.getByTestId('dashboard').waitFor();
await page.waitForTimeout(3200);
await page.getByTestId('next-roast').click();
await page.waitForTimeout(2800);
if (await page.getByTestId('reply').count()) {
  await page.getByTestId('reply').first().click();
  await page.waitForTimeout(2800);
}
await page.getByTestId('share-open').click();
await page.waitForTimeout(3000);
await context.close();

// Mobile and dark previews, kept out of the repository screenshots.
const out = process.env.CAPTURE_EXTRA;
if (out) {
  for (const colorScheme of /** @type {const} */ (['light', 'dark'])) {
    const phone = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-AR', colorScheme });
    const p = await phone.newPage();
    await p.goto(base);
    await p.screenshot({ path: `${out}/landing-mobile-${colorScheme}.png` });
    await demo(p);
    await p.screenshot({ path: `${out}/feed-mobile-${colorScheme}.png` });
    await p.screenshot({ path: `${out}/feed-mobile-full-${colorScheme}.png`, fullPage: true });
    await phone.close();
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', colorScheme });
    const d = await desk.newPage();
    await d.goto(base);
    await d.screenshot({ path: `${out}/landing-desktop-${colorScheme}.png` });
    await demo(d);
    await d.screenshot({ path: `${out}/feed-desktop-${colorScheme}.png` });
    await desk.close();
  }
}
await browser.close();
console.log('captured');
