import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const cd = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.8762, longitude: 33.6235, accuracy: 6 }, permissions: ['geolocation'] });
await cd.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const pd = await cd.newPage();
await pd.goto('http://localhost:3000/driver/login');
await pd.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await pd.goto('http://localhost:3000/driver');
await pd.waitForSelector('[data-testid="driver-nav"]', { timeout: 40000 });
await pd.waitForTimeout(5000);
await pd.screenshot({ path: `/tmp/shots/${process.argv[2]}-a.png` });
await pd.mouse.move(200, 600); await pd.mouse.down(); await pd.mouse.move(200, 640, { steps: 6 }); await pd.mouse.up();
for (let i = 0; i < 6; i++) { await pd.mouse.move(200, 900); await pd.mouse.wheel(0, 300); await pd.waitForTimeout(300); }
await pd.waitForTimeout(3000);
await pd.screenshot({ path: `/tmp/shots/${process.argv[2]}-map.png` });
console.log('stops', await pd.locator('[data-testid="pair-stop"]').allTextContents());
await b.close();
