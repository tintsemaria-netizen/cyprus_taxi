import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
// a zone around Limassol Old Port area (for the client test)
await p.evaluate(() => fetch('/api/v1/admin/no-go', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Военная база Акротири', polygon: [[34.565, 32.93], [34.60, 32.93], [34.615, 33.00], [34.585, 33.03], [34.56, 32.99]] }) }));
await p.goto('http://localhost:3000/admin/no-go'); await p.waitForSelector('[data-testid="nogo-new"]', { timeout: 120000 }); await p.waitForTimeout(3000);
await p.click('[data-testid="nogo-new"]'); await p.waitForTimeout(2500);
const canvas = p.locator('canvas.maplibregl-canvas').first(); const bb = await canvas.boundingBox();
const cx = bb.x + bb.width * 0.62, cy = bb.y + bb.height * 0.35;
for (const [dx, dy] of [[0, 0], [60, -10], [80, 40], [30, 70], [-20, 45]]) { await p.mouse.click(cx + dx, cy + dy); await p.waitForTimeout(300); }
await p.fill('[data-testid="nogo-name"]', 'Закрытая территория');
await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/nogo-admin.png' });
await b.close();
