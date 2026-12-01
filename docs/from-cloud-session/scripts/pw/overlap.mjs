import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const a = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await a.goto('http://localhost:3000/staff/login');
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
const P = { lat: 34.6795, lng: 33.0395 };
console.log(await a.evaluate(async (P) => {
  const zs = (await (await fetch('/api/v1/admin/no-go')).json()).zones.filter((z) => z.name === 'Overlap test');
  for (const z of zs) await fetch(`/api/v1/admin/no-go/${z.id}`, { method: 'DELETE', headers: { 'x-ily-mutation': '1' } });
  const d = 0.0012;
  const r = await fetch('/api/v1/admin/no-go', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ name: 'Overlap test', kind: 'POINT', polygon: [[P.lat - d, P.lng - d], [P.lat - d, P.lng + d], [P.lat + d, P.lng + d], [P.lat + d, P.lng - d]], points: [{ lat: P.lat, lng: P.lng, name: 'Gate 2' }], dropPoints: [{ lat: P.lat + 0.00003, lng: P.lng + 0.00002, name: 'Высадка 1' }], active: true }) });
  return r.status + ' ' + (await r.text()).slice(0, 200);
}, P));
await a.goto('http://localhost:3000/admin/pickup-points'); await a.waitForSelector('[data-testid="nogo-row"]', { timeout: 180000 }); await a.waitForTimeout(2500);
await a.locator('[data-testid="nogo-row"]', { hasText: 'Overlap test' }).locator('text=Изменить').click(); await a.waitForTimeout(3000);
for (const m of ['point', 'drop']) {
  await a.click(`[data-testid="nogo-mode-${m}"]`); await a.waitForTimeout(1500);
  const box = await a.locator('.maplibregl-canvas').boundingBox();
  await a.screenshot({ path: `/tmp/shots/overlap-${m}.png`, clip: { x: box.x + box.width / 2 - 150, y: box.y + box.height / 2 - 110, width: 300, height: 180 } });
  await a.click(`[data-testid="nogo-mode-${m}"]`); await a.waitForTimeout(500);
}
await b.close();
