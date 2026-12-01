import { chromium } from 'playwright-core';
const LIVE = 'https://cyprustaxi.ackedberryes.store';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1400, height: 820 }, locale: 'ru-RU', colorScheme: 'dark', ignoreHTTPSErrors: true });
// Serve the LOCAL build under the live origin, so the Google key's referrer rule accepts it.
await c.route(LIVE + '/**', async (route) => {
  const u = route.request().url().replace(LIVE, 'http://localhost:3000');
  const r = await fetch(u, { method: route.request().method(), headers: (() => { const h = { ...route.request().headers(), host: 'localhost:3000' }; if (h.origin) h.origin = 'http://localhost:3000'; if (h.referer) h.referer = h.referer.replace(LIVE, 'http://localhost:3000'); return h; })(), body: route.request().postData() ?? undefined, redirect: 'manual' });
  const headers = Object.fromEntries(r.headers.entries()); delete headers['content-encoding']; delete headers['content-length'];
  if (headers['set-cookie']) headers['set-cookie'] = headers['set-cookie'].replace(/Domain=[^;]+;?/gi, '');
  await route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) });
});
const p = await c.newPage(); p.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url().slice(0, 120)); }); p.on('requestfailed', (r) => console.log('FAILED', r.url().slice(0, 120), r.failure()?.errorText)); const errs = []; p.on('pageerror', (e) => errs.push(e.stack?.slice(0, 900) || e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 400)); });
await p.goto(LIVE + '/staff/login');
console.log('login', await p.evaluate(async () => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) })).status));
await p.context().addCookies([{ name: 'il-y-locale', value: 'ru', url: LIVE }]);
await p.goto(LIVE + '/admin/fixed-prices'); await p.waitForTimeout(10000); console.log('url', p.url()); await p.screenshot({ path: '/tmp/shots/309-g-page.png' });
console.log('google?', await p.evaluate(() => !!window.google?.maps));
console.log('early errors:', errs.join('\n').slice(0, 1500)); await p.getByRole('button', { name: 'Paphos (PFO)' }).click({ timeout: 20000 }); await p.waitForTimeout(2000);
await p.screenshot({ path: '/tmp/shots/310-g-before.png' });
await p.locator('[data-testid="zone-new"]').click(); await p.waitForTimeout(4000);
await p.screenshot({ path: '/tmp/shots/311-g-new.png' });
console.log('form', await p.locator('[data-testid="zone-form"]').count());
console.log('errors:', errs.length ? errs.join('\n---\n') : 'none');
await b.close();
