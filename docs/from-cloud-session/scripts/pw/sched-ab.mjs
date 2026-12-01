import { chromium } from 'playwright-core';
const tag = process.argv[2];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/driver/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/driver');
await p.waitForTimeout(4000);
await p.screenshot({ path: '/tmp/shots/'+tag+'-home.png' }); await p.getByText('ПП', { exact: true }).first().click();
await p.waitForTimeout(3500);
await p.screenshot({ path: `/tmp/shots/${tag}-list.png` });
await p.getByText('Предзаказ · попутчик').first().click();
await p.waitForSelector('[data-testid="pair-stops"]', { timeout: 20000 }).catch(() => console.log('no pair stops'));
await p.waitForTimeout(1500);
for (const [i, y] of [[1, 0], [2, 700], [3, 1400]]) {
  await p.evaluate((y) => { document.querySelectorAll('.card').forEach((d) => { d.scrollTop = y; }); }, y);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `/tmp/shots/${tag}-detail${i}.png` });
}
console.log('arrive lines', await p.locator('[data-testid="arrive-line"]').count());
await b.close();
