import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: 34.8800, longitude: 33.6100 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="center-pin"]', { timeout: 180000 }); await c.waitForTimeout(6000);
await c.mouse.move(195, 420); await c.mouse.wheel(0, 300); await c.waitForTimeout(2000);
await c.screenshot({ path: '/tmp/shots/arr-0.png' });
// drag the map so the centre goes south-east into the territory
await c.mouse.move(250, 560); await c.mouse.down();
for (let i = 1; i <= 15; i++) { await c.mouse.move(250 - i * 6, 560 - i * 7); await c.waitForTimeout(30); }
await c.screenshot({ path: '/tmp/shots/arr-1.png' });
await c.mouse.up();
for (let k = 2; k <= 6; k++) { await c.waitForTimeout(k === 2 ? 350 : 250); await c.screenshot({ path: `/tmp/shots/arr-${k}.png` }); }
await c.waitForTimeout(2500); await c.screenshot({ path: '/tmp/shots/arr-9.png' });
console.log(await c.locator('[data-testid="pickup-territory"]').count());
await b.close();
