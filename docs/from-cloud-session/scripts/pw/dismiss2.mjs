import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.68, longitude: 33.038 }, permissions: ['geolocation'] });
const d = await ctx.newPage();
const shot = (n) => d.screenshot({ path: `/tmp/shots/X${n}.png` });
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1000);
// 1 car list
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(700); await shot(1);
await d.mouse.click(300, 470); await d.waitForTimeout(500); await shot(2);
// 2 co-rider i (Мои машины)
await d.locator('[data-testid=drawer-cars]').click(); await d.waitForTimeout(800);
await d.locator('[data-testid=share-info]').click(); await d.waitForTimeout(500); await d.locator('[data-testid=share-info]').scrollIntoViewIfNeeded(); await shot(3);
await d.mouse.click(200, 60); await d.waitForTimeout(500); await shot(4);
// 3 pre-booking ⓘ
await d.locator('[data-testid=drawer-cars]').click(); await d.waitForTimeout(500);
await d.locator('[data-testid=drawer-prebook]').click(); await d.waitForTimeout(2500);
const pi = d.locator('[data-testid=prebook-info]');
console.log('prebook-info', await pi.count());
if (await pi.count()) { await pi.click(); await d.waitForTimeout(500); await shot(5); await d.mouse.click(200, 60); await d.waitForTimeout(500); await shot(6); }
// 4 admin zone menu
const a = await ctx.newPage();
await a.goto('http://localhost:3000/staff/login').catch(() => {});
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await a.goto('http://localhost:3000/admin/fixed-prices'); await a.waitForTimeout(6000);
const pm = a.locator('[data-testid=panel-menu]');
console.log('panel-menu', await pm.count());
if (await pm.count()) { await pm.first().click(); await a.waitForTimeout(500); await a.screenshot({ path: '/tmp/shots/X7.png' }); await a.mouse.click(200, 700); await a.waitForTimeout(500); await a.screenshot({ path: '/tmp/shots/X8.png' }); console.log('menu after outside', await a.locator('[data-testid=panel-menu-list]').count()); }
await b.close();
