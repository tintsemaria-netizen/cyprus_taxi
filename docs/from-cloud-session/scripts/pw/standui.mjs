import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const S = { lat: 34.7185, lng: 32.4905 };
async function driver(login, ui) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: S.lat, longitude: S.lng }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/driver/login');
  await p.evaluate(async ([login, ui]) => { localStorage.setItem('ily-stand-ui', ui); await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password: process.env.LOCAL_TEST_PASSWORD }) }); await fetch('/api/v1/driver/availability', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ onDuty: true, available: true }) }); }, [login, ui]);
  await p.goto('http://localhost:3000/driver');
  return p;
}
const first = await driver('petros', '2'); await first.waitForSelector('[data-testid="driver-stand"]', { timeout: 120000 });
for (const ui of ['xl']) {
  const p = await driver('maria', ui);
  await p.waitForSelector('[data-testid="driver-stand"]', { timeout: 120000 });
  await p.waitForTimeout(12000);
  await p.screenshot({ path: `/tmp/shots/stand-ui${ui}.png` });
  if (ui === '1') { await p.click('[data-testid="driver-stand"] button'); await p.waitForTimeout(800); await p.screenshot({ path: '/tmp/shots/stand-ui1-open.png' }); }
  await p.context().close();
}
await first.evaluate(() => window.dispatchEvent(new Event('il-y:driver-menu'))); await first.waitForTimeout(1500);
await first.locator('[data-testid="takes-comfort"]').scrollIntoViewIfNeeded(); await first.waitForTimeout(500);
await first.screenshot({ path: '/tmp/shots/takes-comfort.png' });
await b.close();
