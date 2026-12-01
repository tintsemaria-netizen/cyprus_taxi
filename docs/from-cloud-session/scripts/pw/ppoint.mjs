import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/no-go'); await p.waitForSelector('[data-testid="nogo-kind-POINT"]', { timeout: 120000 }); await p.waitForTimeout(2500);
await p.click('[data-testid="nogo-kind-POINT"]'); await p.waitForTimeout(800);
await p.click('[data-testid="nogo-new"]'); await p.waitForTimeout(2500);
const canvas = p.locator('canvas.maplibregl-canvas').first(); const bb = await canvas.boundingBox();
const cx = bb.x + bb.width * 0.5, cy = bb.y + bb.height * 0.45;
for (const [dx, dy] of [[-90, -60], [90, -70], [110, 50], [-70, 70]]) { await p.mouse.click(cx + dx, cy + dy); await p.waitForTimeout(300); }
await p.fill('[data-testid="nogo-name"]', 'Аэропорт — выход 3');
await p.click('[data-testid="nogo-mode-point"]'); await p.waitForTimeout(600);
await p.mouse.click(cx + 20, cy + 10); await p.waitForTimeout(1200);
await p.screenshot({ path: '/tmp/shots/ppoint-admin.png' });
await b.close();
