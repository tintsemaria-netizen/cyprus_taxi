import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const S = (n) => `/tmp/shots/how-${n}.png`;
// ---------- ADMIN ----------
const a = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await a.goto('http://localhost:3000/staff/login');
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await a.goto('http://localhost:3000/admin/no-go'); await a.waitForSelector('[data-testid="nogo-kind-POINT"]', { timeout: 120000 }); await a.waitForTimeout(2500);
await a.click('[data-testid="nogo-kind-POINT"]'); await a.waitForTimeout(800);
await a.screenshot({ path: S('a1') });
await a.click('[data-testid="nogo-new"]'); await a.waitForTimeout(1500);
// zoom the map to Limassol Old Port with the wheel over it
const canvas = a.locator('canvas.maplibregl-canvas').first(); let bb = await canvas.boundingBox();
const lim = await a.evaluate(() => 0); void lim;
// fly the MapLibre map: find it via its container
await a.evaluate(() => { const m = (window).__ilyZoneMap; if (m) m.jumpTo({ center: [33.0423, 34.6713], zoom: 15 }); });
const zoomed = await a.evaluate(() => !!(window).__ilyZoneMap);
const AX = bb.x + bb.width * 0.345, AY = bb.y + bb.height * 0.86;
if (!zoomed) { for (let k = 0; k < 7; k++) { await a.mouse.move(AX, AY); await a.mouse.wheel(0, -500); await a.waitForTimeout(400); } }
await a.waitForTimeout(1500); bb = await canvas.boundingBox();
const cx = AX, cy = AY - 60;
for (const [dx, dy] of [[-170, -60], [-110, -140], [-10, -170], [110, -150], [190, -80], [210, 30], [150, 120], [40, 160], [-80, 140], [-180, 60]]) { await a.mouse.click(cx + dx, cy + dy); await a.waitForTimeout(350); }
await a.fill('[data-testid="nogo-name"]', 'Старый порт — стоянка такси');
await a.waitForTimeout(600); await a.screenshot({ path: S('m2') });
await a.click('[data-testid="nogo-mode-point"]'); await a.waitForTimeout(600);
await a.mouse.click(cx + 120, cy + 260); await a.waitForTimeout(700); await a.mouse.click(cx - 60, cy - 80); await a.waitForTimeout(1000);
await a.screenshot({ path: S('m3') });

console.log('zoomed via api:', zoomed);
await b.close();
