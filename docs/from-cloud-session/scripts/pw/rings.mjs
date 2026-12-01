import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
// Clean old PFO test zones, keep things readable.
await p.evaluate(async () => { const r = await (await fetch('/api/v1/admin/fixed-zones')).json(); const d = r.data ?? r; for (const z of d.zones) await fetch('/api/v1/admin/fixed-zones/' + z.id, { method: 'DELETE' }); });
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(8000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(2000);
const mk = async (km, comfort, xl) => {
  await p.locator('[data-testid="ring-new"]').click(); await p.waitForTimeout(800);
  await p.locator('[data-testid="ring-km"]').fill(String(km));
  await p.locator('[data-testid="zone-comfort"]').fill(String(comfort)); await p.locator('[data-testid="zone-xl"]').fill(String(xl));
  await p.locator('[data-testid="zone-save"]').click(); await p.waitForTimeout(1500);
};
await mk(5, 25, 35); await mk(12, 35, 50);
// Third ring: open, then pick the edge by tapping the map
await p.locator('[data-testid="ring-new"]').click(); await p.waitForTimeout(1000);
const box = await p.locator('[data-testid="zone-map"]').boundingBox();
await p.mouse.click(box.x + box.width * 0.12, box.y + box.height * 0.3); await p.waitForTimeout(800);
console.log('picked km:', await p.locator('[data-testid="ring-km"]').inputValue());
await p.locator('[data-testid="zone-comfort"]').fill('50'); await p.locator('[data-testid="zone-xl"]').fill('70');
await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded();
await p.screenshot({ path: '/tmp/shots/340-ring-editing.png' });
await p.locator('[data-testid="ring-radius"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/shots/341-ring-form.png' });
await p.locator('[data-testid="zone-save"]').click(); await p.waitForTimeout(2000);
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/shots/342-rings-map.png' });
await p.locator('[data-testid="zone-row"]').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/shots/343-rings-list.png' });
// quotes: 4 km, 9 km, 20 km, 30 km north of PFO
const q = await p.evaluate(async () => {
  const ap = { lat: 34.718, lng: 32.4857 }; const out = {};
  for (const km of [4, 9, 20, 30]) {
    const r = await fetch('/api/v1/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickup: ap, dropoff: { lat: ap.lat + km / 111.32, lng: ap.lng + 0.02 }, vClass: 'COMFORT', passengerCount: 1 }) });
    const j = await r.json(); out[km + ' km'] = r.status + ' ' + JSON.stringify(j.data?.fare ?? j.data?.quote?.fare ?? j.error?.code ?? '').slice(0, 120);
  } return out; });
console.log(q);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
