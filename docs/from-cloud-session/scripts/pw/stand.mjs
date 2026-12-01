import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const S = { lat: 34.7185, lng: 32.4905 };
const poly = [[S.lat - 0.0012, S.lng - 0.0015], [S.lat - 0.0012, S.lng + 0.0015], [S.lat + 0.0012, S.lng + 0.0015], [S.lat + 0.0012, S.lng - 0.0015]];
// admin: create the stand
const a = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await a.goto('http://localhost:3000/staff/login');
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
console.log(await a.evaluate(async (poly) => { const z = (await (await fetch('/api/v1/admin/no-go')).json()).zones.filter((z) => z.kind === 'STAND'); for (const x of z) await fetch(`/api/v1/admin/no-go/${x.id}`, { method: 'DELETE', headers: { 'x-ily-mutation': '1' } }); const r = await fetch('/api/v1/admin/no-go', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ name: 'Стоянка такси Пафос', kind: 'STAND', polygon: poly, airport: 'PFO', active: true }) }); return r.status; }, poly));
async function driver(login, shot) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: S.lat, longitude: S.lng }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/driver/login');
  await p.evaluate(async (login) => { await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password: process.env.LOCAL_TEST_PASSWORD }) }); await fetch('/api/v1/driver/availability', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ onDuty: true, available: true }) }); }, login);
  await p.goto('http://localhost:3000/driver');
  await p.waitForSelector('[data-testid="driver-stand"]', { timeout: 120000 }).catch(() => console.log('no chip', login));
  await p.waitForTimeout(2000);
  if (shot) await p.screenshot({ path: shot });
  return p;
}
await driver('petros');
await new Promise((r) => setTimeout(r, 1500));
const p = await driver('maria', '/tmp/shots/stand-driver.png');
await p.waitForTimeout(6000); await p.screenshot({ path: '/tmp/shots/stand-driver.png' });
await a.goto('http://localhost:3000/admin/stands'); await a.waitForSelector('[data-testid="stand-queue"]', { timeout: 120000 }); await a.waitForTimeout(6000);
await a.screenshot({ path: '/tmp/shots/stand-admin.png' });
await a.locator('[data-testid="nogo-row"]').first().locator('text=Изменить').click(); await a.waitForTimeout(3000);
await a.screenshot({ path: '/tmp/shots/stand-admin-edit.png' });
await b.close();
