/* global document */ // used inside page.evaluate
// Records real screenshots, the README shots and GIF, the link preview image and the trailer footage from the running
// app (demo data).
//   node scripts/capture.mjs   (needs the app on http://localhost:3000, or set CAPTURE_URL; the GIF needs ffmpeg)
import { chromium, devices } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';

const base = process.env.CAPTURE_URL || 'http://localhost:3000';
const SHOTS = 'docs/readme/shots';
await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch();

async function demo(page) {
  await page.goto(base);
  await page.getByTestId('demo').click();
  await page.getByTestId('dashboard').waitFor();
  await page.getByTestId('takeover-skip').click();
  await page.waitForTimeout(900);
}

/** The canvas itself, not a screenshot of it: the exact PNG a person would share. */
async function saveDownload(page, testId, path) {
  await page.locator(`[data-testid="${testId}"]:enabled`).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  await download.saveAs(path);
}

const shots = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
await demo(shots);
await shots.screenshot({ path: 'docs/screenshots/1-dashboard.png' });
const post = shots.getByTestId('post').first();
await post.getByTestId('reply').first().click();
await post.evaluate((node) => node.scrollIntoView({ block: 'start' }));
await shots.waitForTimeout(1200);
await shots.screenshot({ path: `${SHOTS}/feed-desktop.png` });
await post.getByTestId('post-share').click();
await shots.locator('[data-testid="share-download"]:enabled').waitFor();
await shots.screenshot({ path: 'docs/screenshots/3-share-card.png' });
await saveDownload(shots, 'share-download', `${SHOTS}/share.png`);
await shots.locator('#share-close').click();
if (await shots.getByTestId('report-open').count()) {
  await shots.getByTestId('report-open').click();
  await saveDownload(shots, 'report-save', `${SHOTS}/report.png`);
  await shots.screenshot({ path: 'docs/screenshots/2-gorilla-report.png' });
  await shots.getByTestId('report-close').click();
}
await shots.getByTestId('nav-profile').click();
await shots.waitForTimeout(900);
await shots.screenshot({ path: `${SHOTS}/profile.png` });
await shots.close();

const phone = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2, locale: 'en-US' });
const mobile = await phone.newPage();
await demo(mobile);
await mobile.getByTestId('post').first().evaluate((node) => node.scrollIntoView({ block: 'start' }));
await mobile.waitForTimeout(600);
await mobile.screenshot({ path: `${SHOTS}/feed-mobile.png` });
await phone.close();

// The link preview (og:image): the landing page at the size social sites ask for.
const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'en-US', bypassCSP: true });
await card.goto(base);
await card.getByTestId('demo').waitFor();
await card.addStyleTag({ content: '.top, .foot, .fineprint, .actions, .notice { display: none !important; } .landing { padding-top: 2rem; align-items: start; }' });
await card.evaluate(async () => {
  const image = Object.assign(document.createElement('img'), { src: '/mascot/flex.webp', alt: '', height: 300 });
  image.width = Math.round(300 * 0.928);
  document.querySelector('.hero').append(image);
  await image.decode();
});
await card.waitForTimeout(600);
await card.screenshot({ path: 'public/og.png' });
await card.close();

// The short story for the README: takeover, a reply, the report. Recorded on a phone-sized screen.
await rm('test-results/gif', { recursive: true, force: true });
const reel = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: 'en-US', recordVideo: { dir: 'test-results/gif', size: { width: 390, height: 780 } } });
const gif = await reel.newPage();
await gif.goto(base);
await gif.getByTestId('demo').click();
await gif.getByTestId('takeover').waitFor();
await gif.getByTestId('takeover').waitFor({ state: 'hidden', timeout: 8000 });
await gif.waitForTimeout(700);
const first = gif.getByTestId('post').first();
await first.evaluate((node) => node.scrollIntoView({ behavior: 'smooth', block: 'start' }));
await gif.waitForTimeout(1500);
await first.getByTestId('reply').first().click();
await gif.waitForTimeout(2000);
if (await gif.getByTestId('nav-report').isVisible()) {
  await gif.getByTestId('nav-report').click();
  for (let i = 0; i < 4; i++) {
    await gif.waitForTimeout(1200);
    await gif.getByTestId('report-next').click();
  }
  await gif.waitForTimeout(1200);
}
await reel.close();
const [video] = await readdir('test-results/gif');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.3', '-i', `test-results/gif/${video}`, '-vf',
  'fps=10,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3', `${SHOTS}/demo.gif`]);
console.log(`demo.gif ${((await stat(`${SHOTS}/demo.gif`)).size / 1e6).toFixed(2)} MB`);

await rm('test-results/video', { recursive: true, force: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', recordVideo: { dir: 'test-results/video', size: { width: 1280, height: 720 } } });
const page = await context.newPage();
await page.goto(base);
await page.waitForTimeout(3000);
await page.getByTestId('demo').click();
await page.getByTestId('dashboard').waitFor();
await page.getByTestId('takeover').waitFor({ state: 'hidden', timeout: 8000 });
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

// The trailer, as an mp4. Record it with the Connect button on screen (the server needs OAuth client settings).
const [trailer] = await readdir('test-results/video');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.3', '-i', `test-results/video/${trailer}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', 'docs/trailer/hevy-pet-trailer.mp4']);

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
    await p.getByTestId('nav-profile').click();
    await p.screenshot({ path: `${out}/profile-mobile-${colorScheme}.png`, fullPage: true });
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
