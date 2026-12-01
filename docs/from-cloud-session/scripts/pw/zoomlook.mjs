import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(7000);
await c.screenshot({ path: '/tmp/shots/zl-0.png' });
console.log('overlay after arrival:', await c.locator('[data-testid="center-pin"]').count());
// zoom in with the wheel at a point away from the logo (lower right)
await c.mouse.move(300, 560);
for (let i = 0; i < 4; i++) { await c.mouse.wheel(0, -200); await c.waitForTimeout(150); }
await c.waitForTimeout(3000);
await c.screenshot({ path: '/tmp/shots/zl-1.png' });
console.log('pickup text after zoom:', await c.locator('[data-testid="pickup-spot"].bg-\\[\\#4C9AFF\\]').textContent().catch(() => '?'));
await b.close();
