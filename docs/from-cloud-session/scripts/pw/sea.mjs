import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const errs = []; c.on('page', (p) => p.on('pageerror', (e) => errs.push(e.message.slice(0, 150))));
const p = await c.newPage(); p.on('request', (r) => { if (r.url().includes('/places/reverse')) console.log('reverse', r.url().split('?')[1]); });
await p.goto('http://localhost:3000/');
await p.waitForSelector('[data-testid="center-pin"]', { timeout: 90000 }); await p.waitForTimeout(4000);
const cdp = await c.newCDPSession(p);
const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
for (let k = 0; k < 7; k++) {
  await t('touchStart', 200, 600);
  for (let i = 1; i <= 20; i++) { await t('touchMove', 200, 600 - i * 22); await p.waitForTimeout(25); }
  if (k < 6) { await t('touchEnd'); await p.waitForTimeout(1200); }
}
await p.screenshot({ path: '/tmp/shots/sea-1-drag.png' });
await t('touchEnd'); await p.waitForTimeout(700);
console.log('note:', await p.locator('[data-testid="pin-off-island"]').count());
await p.screenshot({ path: '/tmp/shots/sea-2-note.png' });
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/shots/sea-3-back.png' });
// map picker: pick a destination on the map and move into the sea
await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1200);
await p.getByRole('button', { name: 'На карте' }).last().click(); await p.waitForTimeout(4000);
for (let k = 0; k < 12; k++) { await t('touchStart', 300, 600); for (let i = 1; i <= 20; i++) { await t('touchMove', 300 - i * 10, 600 - i * 22); await p.waitForTimeout(25); } await t('touchEnd'); await p.waitForTimeout(1000); }
await p.waitForTimeout(1500);
console.log('picker note:', await p.locator('[data-testid="picker-off-island"]').count());
await p.screenshot({ path: '/tmp/shots/sea-4-picker.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
