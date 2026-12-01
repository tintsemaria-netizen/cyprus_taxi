import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const d = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1200);
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/K1.png' });
const st = await d.evaluate(() => fetch('/api/v1/driver/availability', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ onDuty: false }) }).then((r) => r.status));
console.log('offline', st);
await d.reload(); await d.waitForTimeout(6000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1200);
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/K2.png' });
const pk = d.locator('[data-testid="pick-MCE 512"]'); if (await pk.isEnabled()) { await pk.click(); await d.waitForTimeout(2500); }
await d.screenshot({ path: '/tmp/shots/K3.png' });
await b.close();
