import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(3000);
await c.mouse.move(195, 420);
for (let i = 0; i < 4; i++) { await c.mouse.wheel(0, 250); await c.waitForTimeout(400); }
await c.waitForTimeout(2000);
await c.screenshot({ path: '/tmp/shots/mp-6-client-out.png' });
await c.locator('[data-testid="pickup-spot"]').nth(2).click(); await c.waitForTimeout(2500);
await c.screenshot({ path: '/tmp/shots/mp-7-client-p1.png' });
await b.close();
