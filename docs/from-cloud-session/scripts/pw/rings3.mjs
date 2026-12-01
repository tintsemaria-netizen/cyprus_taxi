import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.evaluate(async () => { const r = await (await fetch('/api/v1/admin/fixed-zones')).json(); const d = r.data ?? r; for (const z of d.zones) await fetch('/api/v1/admin/fixed-zones/' + z.id, { method: 'DELETE' }); });
for (const [km, c1, c2, name] of [[5, 2500, 3500, ''], [12, 3500, 5000, ''], [25, 5000, 7000, '']]) await p.evaluate(async (a) => fetch('/api/v1/admin/fixed-zones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ airport: 'PFO', name: 'до ' + a[0] + ' км', radiusM: a[0] * 1000, comfortCents: a[1], xlCents: a[2] }) }), [km, c1, c2]);
await p.evaluate(async () => fetch('/api/v1/admin/fixed-zones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ airport: 'PFO', name: 'Пейя', polygon: [[34.875, 32.38], [34.875, 32.42], [34.9, 32.42], [34.9, 32.38]], comfortCents: 4500, xlCents: 6500 }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(8000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/shots/350-rings-map.png' });
await p.locator('[data-testid="zone-row"]').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/shots/351-rings-list.png' });
await p.evaluate(() => window.scrollTo(0, 0));
await p.locator('[data-testid="ring-new"]').click(); await p.waitForTimeout(2000);
await p.locator('[data-testid="ring-km"]').fill('35'); await p.locator('[data-testid="zone-comfort"]').fill('65'); await p.locator('[data-testid="zone-xl"]').fill('90'); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/352-ring-new.png' });
await p.locator('[data-testid="ring-radius"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/shots/353-ring-form.png' });
// quotes: 4 km, 9 km, 20 km, 30 km north of PFO
const q = await p.evaluate(async () => {
  const ap = { lat: 34.718, lng: 32.4857 }; const out = {};
  for (const km of [4, 9, 20, 30, 'peyia']) {
    const r = await fetch('/api/v1/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickup: ap, dropoff: km === 'peyia' ? { lat: 34.885, lng: 32.40 } : { lat: ap.lat + km / 111.32, lng: ap.lng + 0.02 }, vClass: 'COMFORT', passengerCount: 1 }) });
    const j = await r.json(); const d = j.data ?? j; out[km + ' km'] = r.status + ' ' + JSON.stringify({ kind: d.fareKind ?? d.quote?.fareKind, cents: d.fareCents ?? d.quote?.fareCents ?? d.totalCents, zone: d.fixedZone ?? d.quote?.fixedZone }).slice(0, 160);
  } return out; });
console.log(q);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
