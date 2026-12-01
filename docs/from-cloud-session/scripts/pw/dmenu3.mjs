import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const d = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(7000);
await d.screenshot({ path: '/tmp/shots/M0-home.png' });
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/M1-menu.png' });
for (const s of ['settings']) {
  await d.locator(`[data-testid=drawer-${s}]`).click(); await d.waitForTimeout(2000);
  await d.screenshot({ path: `/tmp/shots/M-${s}.png` });
}
await d.locator('[data-testid=theme-toggle]').click(); await d.waitForTimeout(1200);
await d.screenshot({ path: '/tmp/shots/M-theme.png' });
await b.close();
