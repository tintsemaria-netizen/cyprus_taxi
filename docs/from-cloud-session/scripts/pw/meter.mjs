import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const cd = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.693, longitude: 33.23, accuracy: 6 }, permissions: ['geolocation'] });
await cd.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const pd = await cd.newPage();
await pd.goto('http://localhost:3000/driver/login');
await pd.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await pd.goto('http://localhost:3000/driver');
await pd.waitForSelector('[data-testid="gps-meter"]', { timeout: 25000 }).catch(() => console.log('no meter'));
await pd.waitForTimeout(1500);
await pd.screenshot({ path: '/tmp/shots/40-driver-gps-meter.png' });
const sw = pd.getByTestId('swipe-complete');
if (await sw.count()) {
  const box = await sw.boundingBox();
  await pd.mouse.move(box.x + 20, box.y + box.height / 2); await pd.mouse.down();
  await pd.mouse.move(box.x + box.width - 5, box.y + box.height / 2, { steps: 12 }); await pd.mouse.up();
  await pd.waitForTimeout(2500);
  await pd.screenshot({ path: '/tmp/shots/41-fare-preview-meter.png' });
}
await b.close();
