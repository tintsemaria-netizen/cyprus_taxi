import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const d = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.evaluate(() => window.dispatchEvent(new Event('il-y:driver-menu'))); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/P0-drawer.png' });
const prof = d.locator('text=Профиль').first(); if (await prof.count()) { await prof.click(); await d.waitForTimeout(2500); }
await d.screenshot({ path: '/tmp/shots/P1-profile.png', fullPage: true });
const h = await d.evaluate(() => { let m = 0; document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY.match(/auto|scroll/)) m = Math.max(m, e.scrollHeight); }); return m; }); console.log('h', h);
for (let i = 0; i * 700 < h; i++) { await d.evaluate((y) => { document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY.match(/auto|scroll/)) e.scrollTop = y; }); }, i * 700); await d.waitForTimeout(400); await d.screenshot({ path: `/tmp/shots/P-${i}.png` }); }
await b.close();
