import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true });
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
await p.goto('http://localhost:3000/');
const r = await p.evaluate(async () => {
  const res = await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `elena${Date.now()}@example.com`, password: process.env.LOCAL_TEST_PASSWORD, name: 'Elena' }) });
  return res.status + ' ' + (await res.text()).slice(0, 120);
});
console.log('register', r);
await p.evaluate(() => sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.8751, lng: 33.6249, label: 'Аэропорт Ларнаки (LCA)' }, d: { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' }, c: 'COMFORT' })));
await p.reload();
await p.waitForTimeout(7000);
await p.screenshot({ path: '/tmp/shots/01-review.png' });
const sw = p.getByTestId('share-options');
console.log('share options visible:', await sw.count());
if (await sw.count()) {
  await sw.locator('label').first().click();
  await p.waitForTimeout(2500);
  await sw.scrollIntoViewIfNeeded();
  await p.screenshot({ path: '/tmp/shots/02-review-share-on.png' });
}
await ctx.storageState({ path: '/tmp/pw/passenger.json' });
await b.close();
