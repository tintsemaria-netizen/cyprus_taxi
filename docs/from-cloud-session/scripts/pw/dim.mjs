import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(6000);
await c.mouse.move(195, 420); for (let i = 0; i < 25; i++) { await c.mouse.wheel(0, 300); await c.waitForTimeout(200); }
await c.waitForTimeout(2500);
await c.screenshot({ path: '/tmp/shots/dim.png', clip: { x: 0, y: 100, width: 390, height: 560 } });
await b.close();
