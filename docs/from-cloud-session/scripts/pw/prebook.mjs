import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.6905, longitude: 33.0350 }, permissions: ['geolocation'] });
const p = await ctx.newPage();
const now = Date.now();
const pk = { lat: 34.6915, lng: 33.0360, label: 'Agias Fylaxeos 244A, Lemesos 3083, Cyprus' };
const dr = { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)', postcode: '7020' };
const free = [
  { bookingId: 'f1', pickup: pk, dropoff: dr, stop: null, vClass: 'COMFORT', passengerName: 'Ilias', passengerRating: { average: 4.8, count: 12 }, passengerCount: 2, luggageCount: 2, note: null, flightNumber: null, scheduledAt: null, fareCents: 5978, priceType: 'METER', currency: 'EUR', waitingSince: new Date(now - 30000).toISOString(), expiresAt: new Date(now + 90000).toISOString(), expiresInMs: 90000, distanceM: 1200 },
  { bookingId: 'f2', pickup: { lat: 34.70, lng: 33.05, label: 'Limassol Marina' }, dropoff: { lat: 34.92, lng: 33.63, label: 'Larnaca, Finikoudes', postcode: '6023' }, stop: null, vClass: 'XL', passengerName: 'Maria', passengerRating: null, passengerCount: 5, luggageCount: 4, note: null, flightNumber: null, scheduledAt: null, fareCents: 8200, priceType: 'METER', currency: 'EUR', waitingSince: new Date(now - 10000).toISOString(), expiresAt: new Date(now + 110000).toISOString(), expiresInMs: 110000, distanceM: 2600 },
];
const path = [[34.6915, 33.036], [34.70, 33.12], [34.715, 33.2], [34.74, 33.3], [34.77, 33.4], [34.80, 33.5], [34.84, 33.57], [34.8751, 33.6249]];
await p.route('**/api/v1/routes/estimate', (r) => r.fulfill({ json: { available: true, path } }));
await p.route('**/api/v1/driver/free-orders', (r) => r.request().method() === 'GET' ? r.fulfill({ json: { orders: free } }) : r.continue());
await p.route('**/api/v1/driver/free-orders/f1', (r) => r.fulfill({ json: { order: { ...free[0], fareBreakdown: null, pickupEtaSec: 240, pickupDistanceM: 1200, roadRouted: true } } }));
const at = new Date(now + 26 * 3600e3).toISOString();
const item = { passengerRating: { average: 4.8, count: 12 }, bookingId: 's1', reference: 'R-1001', pickupAt: at, pickupLabel: pk.label, dropoffLabel: dr.label, dropoffPostcode: '7020', vClass: 'COMFORT', passengerCount: 2, fareCents: 5978, priceType: 'METER', minCents: null, flightNumber: 'A3 911', airport: true, note: null, share: null };
await p.route('**/api/v1/driver/scheduled', (r) => r.fulfill({ json: { available: [item], mine: [{ ...item, bookingId: 's2', passengerName: 'Maria', passengerRating: null, pickupAt: new Date(Date.now() + 50 * 3600e3).toISOString(), canReleaseFreely: true }], blocked: null, rules: { protectMin: 60, convertMin: 30, leadMin: 60, lateReleaseMin: 120 } } }));
await p.route('**/api/v1/driver/scheduled/s1', (r) => r.fulfill({ json: { ride: { ...item, mine: false, passengerName: 'Ilias', passengerRating: { average: 4.8, count: 12 }, luggageCount: 2, fareBreakdown: null, pickup: pk, dropoff: dr, trip: { distanceM: 72000, etaSec: 3600, path, roadRouted: true }, pair: null, blocked: null } } }));
await p.goto('http://localhost:3000/driver/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.evaluate(() => fetch('/api/v1/driver/availability', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ onDuty: true }) }));
await p.goto('http://localhost:3000/driver'); await p.waitForTimeout(6000);
await p.locator('[data-testid=driver-menu-btn]').click(); await p.waitForTimeout(1000);
await p.locator('[data-testid=drawer-prebook]').click(); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/shots/O3-prebook.png' });
await p.locator('[data-testid=drawer-prebook-body] [role=tab]').nth(1).click(); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/O5-mine.png' });
await p.locator('[data-testid=drawer-prebook-body] [role=tab]').nth(0).click(); await p.waitForTimeout(1500);
await p.locator('[data-testid=drawer-prebook-body] button').filter({ hasText: /Посмотреть|Смотреть|View/ }).first().click().catch((e) => console.log('noview', e.message.slice(0, 80)));
await p.waitForTimeout(8000);
await p.screenshot({ path: '/tmp/shots/O4-prebookdetail.png' });
await b.close();
