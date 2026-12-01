import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', geolocation: { latitude: 34.8790, longitude: 33.6160 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="center-pin"]', { timeout: 180000 }); await c.waitForTimeout(7000);
await c.screenshot({ path: '/tmp/shots/en-0.png' });
const pin = await c.locator('[data-testid="center-pin"]').boundingBox();
// drag map so that the centre moves ~250 m south-east (map moves up-left)
await c.mouse.move(200, 500); await c.mouse.down();
for (let i = 1; i <= 20; i++) { await c.mouse.move(200 - i * 4, 500 - i * 4); await c.waitForTimeout(20); }
await c.mouse.up();
for (let k = 1; k <= 5; k++) { await c.waitForTimeout(k === 1 ? 250 : 200); await c.screenshot({ path: `/tmp/shots/en-${k}.png` }); }
await c.waitForTimeout(2000); await c.screenshot({ path: '/tmp/shots/en-9.png' });
console.log('territory banner', await c.locator('[data-testid="pickup-territory"]').count(), 'overlay', await c.locator('[data-testid="center-pin"]').count());
await b.close();
