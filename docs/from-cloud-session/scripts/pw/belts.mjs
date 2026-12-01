import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.evaluate(async () => { const r = await (await fetch('/api/v1/admin/fixed-zones')).json(); const d = r.data ?? r; for (const z of d.zones) await fetch('/api/v1/admin/fixed-zones/' + z.id, { method: 'DELETE' }); });
// a hand-drawn centre of Paphos (many corners)
await p.evaluate(async () => fetch('/api/v1/admin/fixed-zones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ airport: 'PFO', name: 'Пафос центр', comfortCents: 2500, xlCents: 3500,
  polygon: [[34.79, 32.40], [34.80, 32.42], [34.795, 32.445], [34.78, 32.46], [34.76, 32.465], [34.745, 32.455], [34.74, 32.43], [34.75, 32.405], [34.77, 32.395]] }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(8000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/shots/360-belt-start.png' });
const belt = async (shot, drag) => {
  await p.locator('[data-testid="belt-new"]').click(); await p.waitForTimeout(2500);
  if (drag) { // drag the top-most corner further north-east
    const box = await p.locator('[data-testid="zone-map"]').boundingBox();
    const pts = await p.locator('[data-testid="zone-map"] .maplibregl-marker').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    const top = pts.reduce((a, q) => (q[1] < a[1] ? q : a));
    await p.mouse.move(top[0], top[1]); await p.mouse.down();
    for (let i = 1; i <= 8; i++) { await p.mouse.move(top[0] + i * 4, top[1] - i * 3); await p.waitForTimeout(30); }
    await p.mouse.up(); await p.waitForTimeout(600);
  }
  console.log('corners:', await p.locator('[data-testid="zone-form"] .text-xs.text-muted').first().textContent(), 'name:', await p.locator('[data-testid="zone-name"]').inputValue(), 'price:', await p.locator('[data-testid="zone-comfort"]').inputValue());
  await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: shot });
  await p.locator('[data-testid="zone-save"]').click(); await p.waitForTimeout(2500);
};
await belt('/tmp/shots/361-belt2-drawing.png', true);
await belt('/tmp/shots/362-belt3-drawing.png', false);
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(800);
await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/shots/363-belts-done.png' });
await p.locator('[data-testid="zone-row"]').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/shots/364-belts-list.png' });
const q = await p.evaluate(async () => {
  const ap = { lat: 34.718, lng: 32.4857 }; const out = {};
  for (const [n, pt] of [['центр', { lat: 34.77, lng: 32.43 }], ['пояс 2', { lat: 34.81, lng: 32.43 }], ['пояс 3', { lat: 34.84, lng: 32.43 }], ['дальше', { lat: 34.95, lng: 32.43 }]]) {
    const r = await fetch('/api/v1/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickup: ap, dropoff: pt, vClass: 'COMFORT', passengerCount: 1 }) });
    const j = await r.json(); const d = j.data ?? j; out[n] = (d.fareCents ?? d.quote?.fareCents ?? d.totalCents) + ' ' + (d.fareKind ?? d.quote?.fareKind ?? d.fixedZone?.name ?? '');
  } return out; });
console.log(q);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
