import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.6905, longitude: 33.0350 }, permissions: ['geolocation'] });
const p = await ctx.newPage();
const offer = { offerId: 'demo', expiresAt: new Date(Date.now() + 15000).toISOString(), expiresInMs: 15000, pickupEtaSec: 120, pickupDistanceM: 100,
  pickup: { lat: 34.6915, lng: 33.0360, label: 'Agias Fylaxeos 244A, Lemesos 3083, Cyprus' }, dropoff: { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)', postcode: '7020' }, stop: { lat: 34.75, lng: 33.25, label: 'Columbia Beach Resort, Pissouri' },
  vClass: 'COMFORT', passengerCount: 1, passengerName: 'Ilias', passengerRating: { average: 4.8, count: 12 }, note: null, scheduledAt: null, fareCents: 5978, priceType: 'METER', currency: 'EUR', fareBreakdown: null };
await p.route('**/api/v1/driver/offers', (r) => r.request().method() === 'GET' ? r.fulfill({ json: { offer: { ...offer, expiresAt: new Date(Date.now() + 15000).toISOString() } } }) : r.continue());
await p.route('**/api/v1/routes/estimate', (r) => r.fulfill({ json: { available: true, path: [[34.6915, 33.036], [34.70, 33.12], [34.715, 33.2], [34.74, 33.3], [34.77, 33.4], [34.80, 33.5], [34.84, 33.57], [34.8751, 33.6249]] } }));
await p.goto('http://localhost:3000/driver/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.evaluate(() => fetch('/api/v1/driver/availability', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ onDuty: true }) }).then((r) => r.status)).then((s) => console.log('online', s));
await p.goto('http://localhost:3000/driver'); await p.waitForSelector('[data-testid=offer-accept]', { timeout: 60000 }); await p.waitForTimeout(12000);
await p.screenshot({ path: '/tmp/shots/OF2.png' });
await b.close();
