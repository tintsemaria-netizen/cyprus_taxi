import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(3000);
// quotes: 4 km, 9 km, 20 km, 30 km north of PFO
const q = await p.evaluate(async () => {
  const ap = { lat: 34.718, lng: 32.4857 }; const out = {};
  for (const km of [4, 9, 20, 30]) {
    const r = await fetch('/api/v1/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickup: ap, dropoff: { lat: ap.lat + km / 111.32, lng: ap.lng + 0.02 }, vClass: 'COMFORT', passengerCount: 1 }) });
    const j = await r.json(); const d = j.data ?? j; out[km + ' km'] = r.status + ' ' + JSON.stringify({ kind: d.fareKind ?? d.quote?.fareKind, cents: d.fareCents ?? d.quote?.fareCents ?? d.totalCents, zone: d.fixedZone ?? d.quote?.fixedZone }).slice(0, 160);
  } return out; });
console.log(q);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
