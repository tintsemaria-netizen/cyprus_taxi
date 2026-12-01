import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: 34.7190, longitude: 32.4880 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(6000);
await c.screenshot({ path: '/tmp/shots/exp-0.png' });
await c.locator('[aria-expanded="false"]').first().focus(); await c.keyboard.press('Enter'); await c.waitForTimeout(3000);
await c.screenshot({ path: '/tmp/shots/exp-1.png' });
await b.close();
