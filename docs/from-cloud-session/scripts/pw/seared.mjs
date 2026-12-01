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
  await t('touchEnd');
  let red = false;
  for (let f = 0; f < 12; f++) { await p.waitForTimeout(100); if (await p.locator('[data-red="1"]').count()) { red = true; await p.screenshot({ path: `/tmp/shots/red-ret-${f}.png` }); if (f > 3) break; } }
  if (red) { console.log('red pin seen; text note:', await p.locator('[data-testid="pin-off-island"]').count()); await p.waitForTimeout(1500); console.log('red after 1.5s:', await p.locator('[data-red="1"]').count()); await p.screenshot({ path: '/tmp/shots/red-ret-end.png' }); break; }
  await p.waitForTimeout(800);
}
await b.close();
