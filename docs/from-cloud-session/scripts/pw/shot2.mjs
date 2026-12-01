import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ storageState: '/tmp/pw/passenger.json', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); if (!sessionStorage.getItem('done-once')) { sessionStorage.setItem('done-once', '1'); sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.8751, lng: 33.6249, label: 'Аэропорт Ларнаки (LCA)' }, d: { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' }, c: 'COMFORT' })); } } catch {} });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/');
await p.waitForTimeout(3500);
await p.locator('#bk-phone').fill('+35799111222');
await p.getByRole('button', { name: 'Заказать поездку' }).click();
await p.waitForTimeout(2500);
const sw = p.getByTestId('share-options');
console.log('share options visible:', await sw.count());
await p.screenshot({ path: '/tmp/shots/01-review.png' });
if (await sw.count()) {
  await sw.locator('label').first().click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: '/tmp/shots/02-review-share-on.png' });
  // scroll sheet content to the bottom to see the order button
  await p.evaluate(() => { document.querySelectorAll('div').forEach((d) => { if (d.scrollHeight > d.clientHeight + 20 && getComputedStyle(d).overflowY === 'auto') d.scrollTop = d.scrollHeight; }); });
  await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/shots/03-review-share-bottom.png' });
}
await b.close();
