import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--proxy-server=${process.env.HTTPS_PROXY || ''}`, '--ignore-certificate-errors'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'], ignoreHTTPSErrors: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage();
await p.goto('https://cyprustaxi.ackedberryes.store/', { timeout: 60000 });
p.on('request', (r) => { if (r.url().includes('/places/reverse')) console.log('reverse', r.url().split('?')[1]); });
await p.waitForSelector('[data-testid="center-pin"]', { timeout: 60000 }).catch(() => console.log('NO PIN'));
await p.waitForTimeout(6000);
await p.screenshot({ path: '/tmp/shots/live-0.png' });
const cdp = await c.newCDPSession(p);
const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await t('touchStart', 200, 400);
for (let i = 1; i <= 6; i++) { await t('touchMove', 200 - i * 25, 400 + i * 12); await p.waitForTimeout(8); }
await p.screenshot({ path: '/tmp/shots/live-1-during.png' });
await t('touchEnd');
for (let k = 0; k < 12; k++) { await p.waitForTimeout(150); await p.screenshot({ path: `/tmp/shots/fl-${String(k).padStart(2,'0')}.png`, clip: { x: 95, y: 250, width: 200, height: 200 } }); }
await p.waitForTimeout(4000);
await p.screenshot({ path: '/tmp/shots/live-3-later.png' });
console.log('markers on map (pickup hidden):', await p.locator('.ily-pickup-pin').count());
await b.close();
