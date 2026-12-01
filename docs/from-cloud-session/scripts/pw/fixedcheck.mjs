import { chromium } from 'playwright-core';
import fs from 'fs';
const trip = JSON.parse(fs.readFileSync('/tmp/trip.json', 'utf8')).url;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6795, longitude: 33.0386 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const errs = []; c.on('page', (p) => p.on('pageerror', (e) => errs.push(e.message.slice(0, 150))));
const p = await c.newPage();
for (const [n, u] of [['home', 'http://localhost:3000/'], ['track', trip]]) {
  await p.goto(u); await p.waitForTimeout(5000);
  const info = await p.evaluate(() => { const f = document.querySelector('[data-testid="fixed-top"]'); const sp = f?.previousElementSibling; const hd = f?.firstElementChild; return { pos: f && getComputedStyle(f).position, h: f?.offsetHeight, spacer: sp?.offsetHeight, bg: hd && getComputedStyle(hd).backgroundColor }; });
  console.log(n, JSON.stringify(info));
  await p.screenshot({ path: `/tmp/shots/130-${n}.png` });
}
// open the destination editor (keyboard-like flow) on home
await p.goto('http://localhost:3000/'); await p.waitForTimeout(4000);
await p.getByPlaceholder('Пункт назначения').first().click().catch(async () => { await p.getByText('Пункт назначения').first().click({ force: true }).catch(()=>{}); }); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/131-home-editor.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
