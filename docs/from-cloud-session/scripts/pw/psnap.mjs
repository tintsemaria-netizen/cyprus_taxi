import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('il-y-theme', 'dark'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(9000);
console.log('note:', await p.locator('[data-testid="pickup-snap-note"]').count());
await p.screenshot({ path: '/tmp/shots/ppoint-client.png' });
await b.close();
