import { chromium } from 'playwright-core';
const [w, h, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' }); // no geolocation permission → refused
const d = await ctx.newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'maria', password: process.env.LOCAL_TEST_PASSWORD }) }));
const real = await d.evaluate(() => fetch('/api/v1/driver/current-trip').then((r) => r.json()));
await d.route('**/api/v1/driver/current-trip', async (r) => {
  const body = JSON.parse(JSON.stringify(real)); const data = body.data ?? body;
  data.onDuty = true;
  data.trip = { bookingId: 'demo', reference: 'IL-DEMO', status: 'IN_PROGRESS', revision: 1, pickup: { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' }, dropoff: { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' }, passengerName: 'Elena', passengerPhone: '+35799000000', payment: 'CASH', startCodeRequired: false, passengerCount: 1, luggageCount: 0, childCount: 0, fareCents: 6500, priceType: 'REGULATED_METER_ESTIMATE', fareMinCents: null, vClass: 'COMFORT', scheduledAt: null, waiting: null, noShowAt: null, allowedNext: ['COMPLETED'], note: null, flightNumber: null, arrive: null, passengerLocation: null, stop: null, prebooked: false, passengerRating: null };
  await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
});
await d.route('**/api/v1/driver/pulse', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{"ok":true}}' }));
await d.goto('http://localhost:3000/driver');
await d.getByTestId('gps-off-sheet').waitFor({ timeout: 120000 });
await d.waitForTimeout(800);
await d.screenshot({ path: out });
await b.close();
