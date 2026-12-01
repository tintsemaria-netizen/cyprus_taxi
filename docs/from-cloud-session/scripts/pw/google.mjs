import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
// Stand-in for Google's account chooser: send the browser straight back with a code.
// Our /start answers with a redirect to Google; instead of opening Google, send the browser straight back with a code.
await c.route('**/api/v1/passenger/oauth/google?*', async (route) => {
  const r = await route.fetch({ maxRedirects: 0 });
  const loc = new URL(r.headers()['location']);
  await fetch('http://localhost:4999/?nonce=' + encodeURIComponent(loc.searchParams.get('nonce'))).catch(() => {});
  const back = `${loc.searchParams.get('redirect_uri')}?code=fake-code&state=${encodeURIComponent(loc.searchParams.get('state'))}`;
  await route.fulfill({ status: 302, headers: { location: back, 'set-cookie': r.headers()['set-cookie'] } });
});
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/login'); await p.waitForTimeout(6000);
await p.screenshot({ path: '/tmp/shots/440-login-google.png' });
await p.locator('[data-testid="continue-google"]').click(); await p.waitForTimeout(6000);
console.log('after Google →', p.url());
console.log('me:', await p.evaluate(async () => (await (await fetch('/api/v1/passenger/me')).text()).slice(0, 200)));
await p.screenshot({ path: '/tmp/shots/441-after-google.png' });
// a forged return (wrong state) → back to /login with the message
await p.evaluate(() => fetch('/api/v1/passenger/logout', { method: 'POST' }));
await p.goto('http://localhost:3000/api/v1/passenger/oauth/google/callback?code=x&state=forged'); await p.waitForTimeout(5000);
console.log('forged →', p.url(), '|', await p.locator('.text-danger').first().innerText().catch(() => '-'));
await p.screenshot({ path: '/tmp/shots/442-google-failed.png' });
await p.goto('http://localhost:3000/register'); await p.waitForTimeout(5000); await p.screenshot({ path: '/tmp/shots/443-register-google.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
