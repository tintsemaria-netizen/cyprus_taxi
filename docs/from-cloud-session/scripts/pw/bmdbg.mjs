import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' }, d: { lat: 34.7071, lng: 33.0226, label: 'Limassol Marina' } })); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/');
await p.waitForTimeout(9000);
console.log(await p.locator('button').allInnerTexts());
await b.close();
