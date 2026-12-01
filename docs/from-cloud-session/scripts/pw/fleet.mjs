import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' });
const d = await ctx.newPage();
await ctx.addCookies([{ name: 'tc_staff', value: process.env.TOK, url: 'http://localhost:3000' }]);

await d.goto('http://localhost:3000/fleet'); await d.waitForTimeout(6000);
await d.screenshot({ path: '/tmp/shots/fl-1.png' });
await d.locator('[data-testid^=fleet-driver-]').first().click(); await d.waitForTimeout(6000);
await d.locator('[data-testid=report-trips]').scrollIntoViewIfNeeded(); await d.waitForTimeout(1500);
await d.screenshot({ path: '/tmp/shots/fl-2.png' });
for (let i = 0; i < 8; i++) { await d.mouse.wheel(0, 1500); await d.waitForTimeout(700); }
await d.locator('[data-testid=report-trips] [data-testid=trips-days] button', { hasText: 'Lisandrou' }).filter({ hasNotText: 'Отказ' }).first().click(); await d.waitForTimeout(5000);
await d.screenshot({ path: '/tmp/shots/fl-3.png' });
await b.close();
