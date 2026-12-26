// Generates Microsoft Store screenshots (1920×1080) into store-assets/.
// Requires the app at http://localhost:8080 and Playwright's Chromium.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';

await mkdir('store-assets', { recursive: true });
const browser = await chromium.launch();

async function shot(name, { dark = false, setup } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    locale: 'en-US',
    colorScheme: dark ? 'dark' : 'light',
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.click('text=Start with a sample quote');
  await page.waitForSelector('.price-big');
  if (setup) await setup(page);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `store-assets/${name}.png` });
  await context.close();
}

await shot('screenshot-1-quote');
await shot('screenshot-2-hours', {
  setup: async (page) => {
    await page.click('[data-mode="simple"]');
    await page.fill('[data-path="j.hours"]', '3.5');
    await page.fill('[data-path="j.fillerQty"]', '2');
    await page.fill('[data-path="j.fillerPrice"]', '3.50');
    await page.waitForTimeout(200);
  },
});
await shot('screenshot-3-dark', { dark: true });
await browser.close();
console.log('screenshots written to store-assets/');
