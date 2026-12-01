import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', geolocation: { latitude: 34.8790, longitude: 33.6160 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="center-pin"]', { timeout: 180000 }); await c.waitForTimeout(7000);
await c.mouse.move(200, 500); await c.mouse.down();
for (let i = 1; i <= 20; i++) { await c.mouse.move(200 - i * 4, 500 - i * 4); await c.waitForTimeout(20); }
await c.mouse.up();
for (let k = 0; k < 22; k++) {
  const r = await c.evaluate(() => { const e = document.querySelector('.ily-pickup-pin'); const b = e?.getBoundingClientRect(); const o = document.querySelector('[data-testid="center-pin"]')?.getBoundingClientRect(); const s = document.querySelector('.maplibregl-marker svg path[stroke-dasharray]')?.closest('div[style*="position:relative"]')?.getBoundingClientRect(); return { pin: b ? [Math.round(b.x), Math.round(b.y)] : null, overlay: o ? [Math.round(o.x), Math.round(o.y)] : null }; });
  console.log(k * 100, JSON.stringify(r)); await c.waitForTimeout(100);
}
await b.close();
