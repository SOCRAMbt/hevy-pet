// Records real screenshots and the trailer footage from the running app (demo data).
//   node scripts/capture.mjs   (needs the app on http://localhost:3000)
import { chromium } from '@playwright/test';
import { rm } from 'node:fs/promises';

const base = 'http://localhost:3000';
const browser = await chromium.launch();

const shots = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
await shots.goto(base);
await shots.getByTestId('demo').click();
await shots.getByTestId('dashboard').waitFor();
await shots.waitForTimeout(900);
await shots.screenshot({ path: 'docs/screenshots/1-dashboard.png' });
await shots.getByTestId('next-roast').click();
await shots.waitForTimeout(900);
await shots.screenshot({ path: 'docs/screenshots/2-roast-evidence.png' });
await shots.getByTestId('share-open').click();
await shots.getByTestId('share-canvas').waitFor();
await shots.waitForTimeout(900);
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
await page.getByTestId('next-roast').click();
await page.waitForTimeout(2200);
await page.getByTestId('share-open').click();
await page.waitForTimeout(3000);
await context.close();
await browser.close();
console.log('captured');
