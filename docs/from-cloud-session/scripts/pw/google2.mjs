import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ locale: 'ru-RU' });
await c.route('**/api/v1/passenger/oauth/google?*', async (route) => {
  const r = await route.fetch({ maxRedirects: 0 });
  const loc = new URL(r.headers()['location']);
  await fetch('http://localhost:4999/?nonce=' + encodeURIComponent(loc.searchParams.get('nonce'))).catch(() => {});
  await route.fulfill({ status: 302, headers: { location: `${loc.searchParams.get('redirect_uri')}?code=fake-code&state=${encodeURIComponent(loc.searchParams.get('state'))}`, 'set-cookie': r.headers()['set-cookie'] } });
});
const p = await c.newPage();
p.on('response', (r) => { if (r.url().includes('/oauth/google/callback')) console.log('callback', r.status(), 'set-cookie:', (r.headers()['set-cookie'] || '').replace(/=[^;\n]{8,}/g, '=…')); });
await p.goto('http://localhost:3000/login'); await p.waitForTimeout(4000);
await p.locator('[data-testid="continue-google"]').click(); await p.waitForTimeout(5000);
console.log('me raw:', await p.evaluate(async () => { const r = await fetch('/api/v1/passenger/me'); return r.status + ' ' + (await r.text()).slice(0, 160); }));
console.log('cookies:', (await c.cookies()).map((k) => `${k.name}${k.secure ? '(secure)' : ''}`).join(', '));
await b.close();
