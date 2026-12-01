import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' });
const d = await ctx.newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.locator('[data-testid=driver-menu-btn]').click({ force: true }); await d.waitForTimeout(1000);
await d.locator('[data-testid=drawer-trips]').click(); await d.waitForTimeout(2500);
await d.screenshot({ path: '/tmp/shots/tr-1.png' });
await d.locator('[data-testid=drawer-trips-open]').click({ position: { x: 20, y: 10 } }); await d.waitForTimeout(2500);
await d.screenshot({ path: '/tmp/shots/tr-2.png' });
for (let i = 0; i < 6; i++) { await d.mouse.wheel(0, 1200); await d.waitForTimeout(900); }
console.log('days', await d.locator('[data-testid=trips-day]').allInnerTexts());
await d.mouse.wheel(0, -2600); await d.waitForTimeout(800);
await d.screenshot({ path: '/tmp/shots/tr-3.png' });
await b.close();
