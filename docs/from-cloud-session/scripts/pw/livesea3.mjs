import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--proxy-server=${process.env.HTTPS_PROXY || ''}`, '--ignore-certificate-errors'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: false, hasTouch: false, geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'], ignoreHTTPSErrors: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage();
p.on('response', async (r) => { const u = r.url(); if (/\/api\/v1\/(quote|passenger\/bookings|bookings)/.test(u) && r.request().method() === 'POST') console.log('API', u.split('/api/v1')[1], r.status(), (await r.text()).slice(0, 100)); });
await p.goto('https://cyprustaxi.ackedberryes.store/', { timeout: 60000 });
await p.waitForSelector('[data-testid="center-pin"]', { timeout: 60000, state: 'attached' }); await p.waitForTimeout(5000);
const cdp = await c.newCDPSession(p);
const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const drag = async (n) => { for (let k = 0; k < n; k++) { await p.mouse.move(200, 650); await p.mouse.down(); for (let i = 1; i <= 20; i++) { await p.mouse.move(200, 650 - i * 22); await p.waitForTimeout(25); } await p.mouse.up(); await p.waitForTimeout(1500); } };
// destination via «На карте»
await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1500);
await p.getByRole('button', { name: 'На карте' }).last().click(); await p.waitForTimeout(5000);
await drag(3);
const btn = p.getByRole('button', { name: /Подтвердить/ });
console.log('picker note:', await p.locator('[data-testid="picker-off-island"]').count(), 'confirm disabled:', await btn.isDisabled().catch(() => '?'));
await p.screenshot({ path: '/tmp/shots/ls2-picker.png' });
await btn.click({ force: true, timeout: 3000 }).catch(() => console.log('click failed'));
await p.waitForTimeout(4000);
await p.screenshot({ path: '/tmp/shots/ls2-after.png' });
console.log('picker still open:', await p.locator('[data-testid="picker-off-island"]').count());
await b.close();
