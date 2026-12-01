import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(6000);
await c.locator('[data-testid="pickup-spot"]').nth(2).click(); await c.waitForTimeout(4000);
await c.locator('[data-testid="pickup-spot"]').nth(0).click();
for (let k = 0; k < 5; k++) { await c.waitForTimeout(k ? 400 : 150); await c.screenshot({ path: `/tmp/shots/gl-${k}.png` }); }
await b.close();
