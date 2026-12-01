import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('il-y-theme', 'dark'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(20000);
await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1200);
await p.keyboard.type('Larnaca Airport'); await p.waitForTimeout(2500);
await p.getByRole('option').filter({ hasText: /Larnaca/ }).first().click(); await p.waitForTimeout(5000);
await p.getByRole('button', { name: 'Заказать поездку' }).click(); await p.waitForTimeout(4000);
const tog = p.locator('[data-testid="share-options"] label').first();
if (await tog.count()) { await tog.click(); await p.waitForTimeout(800); }
await p.locator('[data-testid="share-options"]').scrollIntoViewIfNeeded().catch(() => {});
console.log('terms:', await p.locator('[data-testid="share-live-terms"]').count(), 'flex:', await p.locator('[data-testid="share-flex"]').count());
await p.locator('[data-testid="share-options"]').screenshot({ path: '/tmp/shots/live-terms.png' }).catch(async () => p.screenshot({ path: '/tmp/shots/live-terms.png' }));
await b.close();
