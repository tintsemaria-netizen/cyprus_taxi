import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.6795, longitude: 33.0386, accuracy: 10 }, permissions: ['geolocation'] });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
await c.route('**/api/v1/passenger/oauth/google?*', async (route) => {
  const r = await route.fetch({ maxRedirects: 0 });
  const loc = new URL(r.headers()['location']);
  await fetch('http://localhost:4999/?nonce=' + encodeURIComponent(loc.searchParams.get('nonce'))).catch(() => {});
  await route.fulfill({ status: 302, headers: { location: `${loc.searchParams.get('redirect_uri')}?code=fake-code&state=${encodeURIComponent(loc.searchParams.get('state'))}`, 'set-cookie': r.headers()['set-cookie'] } });
});
await c.route('**/api/v1/bookings', async (route) => {
  if (route.request().method() !== 'POST') return route.continue();
  await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 'LOGIN_REQUIRED', message: 'Sign in', fieldErrors: {} } }) });
});
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/'); await p.waitForTimeout(1500);
// a route like «Заказать ещё раз» would leave it: Limassol marina → Limassol old port
await p.evaluate(() => sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.6704, lng: 33.0421, label: 'Limassol Marina' }, d: { lat: 34.6722, lng: 33.0442, label: 'Old Port Limassol' }, c: 'XL' })));
await p.goto('http://localhost:3000/'); await p.waitForTimeout(9000);
await p.screenshot({ path: '/tmp/shots/450-route-ready.png' });
for (let i = 0; i < 4 && !(await p.locator('[role="dialog"] [data-testid="continue-google"]').count()); i++) {
  const btns = p.locator('button:visible', { hasText: /Заказать|Подтвердить|Войти и заказать/ });
  const n = await btns.count(); if (!n) { await p.waitForTimeout(1500); continue; }
  const t = await btns.last().innerText(); console.log('pressing:', t.replace(/\n/g, ' '));
  await btns.last().click({ force: true }); await p.waitForTimeout(3000);
}
const modal = p.locator('[role="dialog"]');
console.log('login modal:', await modal.count(), '| google in modal:', await modal.locator('[data-testid="continue-google"]').count());
await p.screenshot({ path: '/tmp/shots/451-modal-google.png' });
await modal.locator('[data-testid="continue-google"]').click(); await p.waitForTimeout(9000);
console.log('back at', p.url(), '| me:', await p.evaluate(async () => (await fetch('/api/v1/passenger/me')).status));
console.log('route kept:', await p.locator('body').innerText().then((t) => /Limassol Marina|Old Port/.test(t)));
await p.screenshot({ path: '/tmp/shots/452-back-with-route.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
