import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
const shot = async (url, file, wait = 4000) => { await p.goto('http://localhost:3000' + url); await p.waitForTimeout(wait); await p.screenshot({ path: file }); };
await shot('/login', '/tmp/shots/400-entrance-passenger.png', 6000);
await shot('/driver/login', '/tmp/shots/401-entrance-driver.png', 6000);
await p.locator('[data-testid="driver-login-mode"]').click(); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/shots/402-entrance-driver-password.png' });
// driver signs in with login + password here
await p.locator('#login-f3').fill('andreas'); await p.locator('#login-f4').fill(process.env.LOCAL_TEST_PASSWORD); await p.locator('[data-testid="driver-password-form"] button.btn-primary').click();
await p.waitForTimeout(5000); console.log('driver by password →', p.url());
await p.evaluate(() => fetch('/api/v1/auth/logout', { method: 'POST' }));
await shot('/staff/login', '/tmp/shots/403-entrance-staff.png', 7000);
// signed-out /driver → driver entrance; signed-out /admin → staff entrance
await p.goto('http://localhost:3000/driver'); await p.waitForTimeout(6000); console.log('signed-out /driver →', p.url());
await p.goto('http://localhost:3000/admin/drivers'); await p.waitForTimeout(5000); console.log('signed-out /admin →', p.url());
// admin typed into the driver page → goes to the admin side
await p.goto('http://localhost:3000/driver/login'); await p.waitForTimeout(3000);
await p.locator('[data-testid="driver-login-mode"]').click(); await p.locator('#login-f3').fill('admin'); await p.locator('#login-f4').fill(process.env.LOCAL_TEST_PASSWORD); await p.locator('[data-testid="driver-password-form"] button.btn-primary').click();
await p.waitForTimeout(5000); console.log('admin on driver page →', p.url());
console.log('errors:', errs.length ? errs : 'none');
await b.close();
