import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.68, longitude: 33.038 }, permissions: ['geolocation'] });
const d = await ctx.newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'maria', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1200);
await d.locator('[data-testid=drawer-settings]').click(); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/ab-1.png' });
await d.locator('[data-testid=auto-accept-switch]').click(); await d.waitForTimeout(800);
await d.locator('[data-testid=auto-accept-info]').click(); await d.waitForTimeout(600);
await d.screenshot({ path: '/tmp/shots/ab-2.png' });
// banner: the next current-trip load returns an auto-accepted ride
const real = await d.evaluate(() => fetch('/api/v1/driver/current-trip').then((r) => r.json()));
await d.locator('[data-testid=auto-accept-switch]').click(); await d.waitForTimeout(500); // back off for the real account
await d.route('**/api/v1/driver/current-trip', async (r) => {
  const body = JSON.parse(JSON.stringify(real));
  const data = body.data ?? body;
  data.trip = { autoAccepted: true, bookingId: 'demo', reference: 'IL-DEMO', status: 'EN_ROUTE', revision: 1, pickup: { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' }, dropoff: { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' }, passengerName: 'Elena', passengerPhone: '+35799000000', payment: 'CASH', startCodeRequired: false, passengerCount: 1, luggageCount: 0, childCount: 0, fareCents: 6500, priceType: 'FIXED', fareMinCents: null, vClass: 'COMFORT', scheduledAt: null, waiting: null, noShowAt: null, allowedNext: ['ARRIVED'], note: null, flightNumber: null, arrive: null, passengerLocation: null, stop: null, prebooked: false, passengerRating: null };
  data.onDuty = true;
  await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
});
await d.keyboard.press('Escape'); await d.mouse.click(30, 400); await d.waitForSelector('text=На месте', { timeout: 20000 }).catch(() => console.log('no trip')); await d.waitForTimeout(1500); console.log('banner', await d.locator('[data-testid=auto-accepted]').count());
await d.screenshot({ path: '/tmp/shots/ab-3.png' });
await b.close();
