import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--proxy-server=${process.env.HTTPS_PROXY || ''}`, '--ignore-certificate-errors'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'], ignoreHTTPSErrors: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage(); await p.addInitScript(() => { window.__vib = []; navigator.vibrate = (x) => { window.__vib.push(x); return true; }; });
await p.goto('https://cyprustaxi.ackedberryes.store/', { timeout: 60000 });
p.on('request', (r) => { if (r.url().includes('/places/reverse')) console.log('reverse', r.url().split('?')[1]); });
await p.waitForSelector('[data-testid="center-pin"]', { timeout: 60000 }).catch(() => console.log('NO PIN'));
await p.waitForTimeout(6000);
await p.screenshot({ path: '/tmp/shots/live-0.png' });
const cdp = await c.newCDPSession(p);
const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
for (let k = 0; k < 7; k++) { await t('touchStart', 200, 650); for (let i = 1; i <= 20; i++) { await t('touchMove', 200, 650 - i * 22); await p.waitForTimeout(25); } await t('touchEnd'); await p.waitForTimeout(300); if (await p.locator('[data-red="1"]').count()) break; }
console.log('red:', await p.locator('[data-red="1"]').count(), 'shake:', await p.locator('.ily-pin-shake').count(), 'text:', await p.locator('[data-testid="pin-off-island"]').count(), 'vibrate:', JSON.stringify(await p.evaluate(() => window.__vib)));
await p.screenshot({ path: '/tmp/shots/live-sea.png' });
await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/shots/live-sea-back.png' });
await b.close();
