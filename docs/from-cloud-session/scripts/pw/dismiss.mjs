import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const d = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.68, longitude: 33.038 }, permissions: ['geolocation'] })).newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1000);
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(800);
console.log('pick open:', await d.locator('[data-testid=car-pick]').count());
await d.mouse.click(300, 420); await d.waitForTimeout(500);
console.log('pick after outside tap:', await d.locator('[data-testid=car-pick]').count());
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(500);
await d.locator('[data-testid=driver-card-plate]').click(); await d.waitForTimeout(500);
console.log('pick after open+close by plate:', await d.locator('[data-testid=car-pick]').count());
// share ⓘ in settings
await d.locator('[data-testid=drawer-settings]').click().catch(() => {}); await d.waitForTimeout(800);
const si = d.locator('[data-testid=share-info]');
if (await si.count()) { await si.click(); await d.waitForTimeout(300); console.log('share info open:', await si.getAttribute('aria-expanded')); await d.mouse.click(200, 100); await d.waitForTimeout(300); console.log('share info after outside:', await si.getAttribute('aria-expanded')); } else console.log('no share-info here');
await b.close();
