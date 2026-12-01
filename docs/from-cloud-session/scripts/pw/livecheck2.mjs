import { chromium, devices } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ ...devices['iPhone 13'], locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'https://il-y.taxi' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
for (const [u, f] of [['/login', 'p'], ['/driver/login', 'd'], ['/staff/login', 's'], ['/staff', 'x']]) {
  await p.goto('https://il-y.taxi' + u); await p.waitForTimeout(6000);
  console.log(u, '→', p.url(), '| h1:', await p.locator('h1').first().innerText().catch(() => '-'));
  await p.screenshot({ path: `/tmp/shots/430-live-${f}.png` });
}
console.log('errors:', errs.length ? errs : 'none');
await b.close();
