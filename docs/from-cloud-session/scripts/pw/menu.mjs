import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(2000);
await p.evaluate(() => fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ email: `m${Date.now()}@example.com`, password: process.env.LOCAL_TEST_PASSWORD, name: 'Ilias' }) }));
await p.goto('http://localhost:3000/'); await p.waitForTimeout(8000);
await p.locator('text=Не сейчас').click().catch(()=>{}); await p.waitForTimeout(800); await p.locator('button[aria-label="Меню аккаунта"]').click(); await p.waitForTimeout(1000);
await p.screenshot({ path: '/tmp/shots/menu-new.png' });
await b.close();
