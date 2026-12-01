import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1100, height: 800 }, locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(15000); await p.screenshot({ path: '/tmp/shots/ring-fixed-dbg.png' }); await p.waitForSelector('[data-testid="zone-new"]', { timeout: 120000 });
await p.screenshot({ path: '/tmp/shots/ring-fixed-page.png' }); await p.click('[data-testid="zone-new"]'); await p.waitForTimeout(3000);
const canvas = p.locator('canvas.maplibregl-canvas').first(); const bb = await canvas.boundingBox();
const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2, R = Math.min(bb.width, bb.height) * 0.3;
const order = [0, 6, 3, 9, 1, 7, 4, 10, 2, 8, 5, 11];
for (const i of order) { const a = (i * 2 * Math.PI) / 12; await p.mouse.click(cx + R * Math.cos(a), cy + R * Math.sin(a)); await p.waitForTimeout(350); }
await p.waitForTimeout(1000);
await p.screenshot({ path: '/tmp/shots/ring-fixed.png', clip: { x: bb.x, y: bb.y, width: bb.width, height: bb.height } });
console.log('vertices:', await p.locator('[data-testid="zone-vertex"]').count());
await b.close();
