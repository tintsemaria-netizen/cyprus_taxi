import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] });
const c = await ctx.newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(5000);
await c.screenshot({ path: '/tmp/shots/rs-0.png' });
await c.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await ctx.setGeolocation({ latitude: 34.6720, longitude: 33.0430 }); // Limassol marina
await c.evaluate(() => { const real = Date.now; Date.now = () => real() + 120000; Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await c.waitForTimeout(6000);
await c.screenshot({ path: '/tmp/shots/rs-1.png' });
console.log('territory banner after return:', await c.locator('[data-testid="pickup-territory"]').count(), 'center pin:', await c.locator('[data-testid="center-pin"]').count());
await b.close();
