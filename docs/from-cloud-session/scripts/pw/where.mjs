import { chromium } from 'playwright-core';
const L = 'https://cyprustaxi.ackedberryes.store';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = () => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' });
let p = await (await ctx()).newPage();
await p.goto(L + '/welcome'); await p.waitForSelector('[data-testid="welcome-features"]', { timeout: 60000 }); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/w1-welcome.png', fullPage: true });
await p.goto(L + '/'); await p.waitForTimeout(6000);
const mb = p.locator('button[aria-haspopup], button[aria-label*="еню"], button[aria-label*="ккаунт"]').first();
console.log('menu btn', await mb.count(), await mb.getAttribute('aria-label').catch(() => ''));
await mb.click().catch((e) => console.log('click fail', e.message)); await p.waitForTimeout(1200);
await p.screenshot({ path: '/tmp/shots/w2-menu.png' });
await p.goto(L + '/support'); await p.waitForSelector('[data-testid="support-page"]', { timeout: 60000 }); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/w3-support.png' });
await p.goto(L + '/privacy'); await p.waitForSelector('[data-testid="legal-privacy"] h2', { timeout: 60000 }); await p.waitForTimeout(1000);
await p.screenshot({ path: '/tmp/shots/w4-privacy.png' });
// driver profile (local, same code)
const d = await (await ctx()).newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(6000);
await d.evaluate(() => window.dispatchEvent(new Event('il-y:driver-menu'))); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/w5-drawer.png' });
const prof = d.locator('text=Профиль').first(); if (await prof.count()) { await prof.click(); await d.waitForTimeout(1500); }
await d.locator('[data-testid="driver-delete-account"]').scrollIntoViewIfNeeded(); await d.waitForTimeout(500);
await d.screenshot({ path: '/tmp/shots/w6-driver-profile.png' });
// admin settings (local)
const a = await (await b.newContext({ viewport: { width: 1200, height: 900 }, locale: 'ru-RU' })).newPage();
await a.goto('http://localhost:3000/staff/login');
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await a.goto('http://localhost:3000/admin/settings'); await a.waitForTimeout(6000);
const f = a.locator('text=Адрес оператора').first(); await f.scrollIntoViewIfNeeded(); await a.waitForTimeout(500);
const bx = await f.boundingBox(); await a.screenshot({ path: '/tmp/shots/w7-admin.png', clip: { x: 0, y: Math.max(0, bx.y - 260), width: 1200, height: 420 } });
await b.close();
