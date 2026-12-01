import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', geolocation: { latitude: 34.6720, longitude: 33.0430 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForTimeout(9000);
await c.screenshot({ path: '/tmp/shots/se-0.png' });
await c.click('[data-testid="schedule-chip"]'); await c.waitForTimeout(2500);
await c.screenshot({ path: '/tmp/shots/se-1.png' });
// close the schedule panel: the ✕ in the sheet
await c.click('button[aria-label="Сбросить маршрут"]'); await c.waitForTimeout(2500);
await c.screenshot({ path: '/tmp/shots/se-2.png' });
console.log(await c.evaluate(() => { const s = document.querySelector('[data-testid="sheet"]') || document.querySelector('[style*="safe-area-inset-bottom"]'); return s ? s.getAttribute('style') : 'none'; }));
await b.close();
