import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/no-go'); await p.waitForSelector('[data-testid="nogo-kind-POINT"]', { timeout: 180000 }); await p.waitForTimeout(2500);
await p.click('[data-testid="nogo-kind-POINT"]'); await p.waitForTimeout(800);
await p.click('[data-testid="nogo-new"]'); await p.waitForTimeout(2500);
const canvas = p.locator('canvas.maplibregl-canvas').first(); const bb = await canvas.boundingBox();
const cx = bb.x + bb.width * 0.5, cy = bb.y + bb.height * 0.45;
for (const [dx, dy] of [[-150, -110], [40, -150], [170, -60], [150, 90], [-20, 140], [-170, 60]]) { await p.mouse.click(cx + dx, cy + dy); await p.waitForTimeout(300); }
await p.fill('[data-testid="nogo-name"]', 'Порт Лимассола');
await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/mp-1-corners.png' });
await p.click('[data-testid="nogo-mode-point"]'); await p.waitForTimeout(600);
for (const [dx, dy] of [[-60, -30], [40, 10], [10, 80]]) { await p.mouse.click(cx + dx, cy + dy); await p.waitForTimeout(500); }
const names = ['Ворота 1', 'Терминал круизов', 'Ворота 5'];
const inputs = p.locator('[data-testid="nogo-point-name"]');
for (let i = 0; i < 3; i++) await inputs.nth(i).fill(names[i]);
await p.waitForTimeout(1000);
await p.screenshot({ path: '/tmp/shots/mp-2-points.png' });
console.log('msg', await p.locator('[data-testid="nogo-msg"]').textContent().catch(() => '-'));
// saved list view of the seeded airport
await p.click('text=Отмена').catch(() => {}); await p.waitForTimeout(500);
await p.locator('[data-testid="nogo-row"] >> text=Изменить').first().click().catch(() => {});
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/shots/mp-3-airport-edit.png' });

// client
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.8745, longitude: 33.6240 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForSelector('[data-testid="pickup-territory"]', { timeout: 180000 }); await c.waitForTimeout(3500);
await c.screenshot({ path: '/tmp/shots/mp-4-client.png' });
await c.locator('[data-testid="pickup-spot"]').nth(2).click(); await c.waitForTimeout(2500);
await c.screenshot({ path: '/tmp/shots/mp-5-client-p1.png' });
console.log('pickup', await c.locator('input').first().inputValue().catch(() => '?'));
await b.close();
