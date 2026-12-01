import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, locale: 'ru-RU', colorScheme: 'dark' });
const d = await ctx.newPage();
await d.goto('http://localhost:3000/staff/login');
console.log(await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }).then(r => r.status)));
await d.goto('http://localhost:3000/admin/' + process.argv[2]); await d.waitForTimeout(8000);
for (const [t,f] of [['Нац. гвардия Кипра','cy'],['Турецкая армия','tr']]) { const el = d.getByText(t).first(); await el.scrollIntoViewIfNeeded(); await el.click(); await d.waitForTimeout(4000); await d.screenshot({ path: '/tmp/shots/nz_'+f+'.png' }); }
await b.close();
