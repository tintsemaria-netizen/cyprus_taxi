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
for (const [dx, dy] of [[-150, -110], [150, -120], [170, 110], [-140, 120]]) { await a.mouse.click(cx + dx, cy + dy); await a.waitForTimeout(350); }
await a.fill('[data-testid="nogo-name"]', 'Старый порт — стоянка такси');
await a.waitForTimeout(600); await a.screenshot({ path: S('a2') });
await a.click('[data-testid="nogo-mode-point"]'); await a.waitForTimeout(600);
await a.mouse.click(cx + 120, cy + 260); await a.waitForTimeout(700); await a.screenshot({ path: S('a3sea') }); await a.mouse.click(cx - 60, cy - 80); await a.waitForTimeout(1000);
await a.screenshot({ path: S('a3') });
await a.click('[data-testid="nogo-save"]'); await a.waitForTimeout(2500);
await a.screenshot({ path: S('a4') });
console.log('zoomed via api:', zoomed);
// ---------- CLIENT ----------
await new Promise((r) => setTimeout(r, 31000)); // zone cache
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('il-y-theme', 'dark'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(9000);
await p.screenshot({ path: S('c1') });
// drag the map inside the territory: the pickup goes back to the point
const cdp = await c.newCDPSession(p);
const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await p.waitForTimeout(5000);
await t('touchStart', 200, 500); for (let i = 1; i <= 10; i++) { await t('touchMove', 200 + i * 6, 500 + i * 4); await p.waitForTimeout(30); }
await p.screenshot({ path: S('c2') });
await t('touchEnd'); await p.waitForTimeout(3500);
await p.screenshot({ path: S('c3') });
await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1200);
await p.keyboard.type('Larnaca Airport'); await p.waitForTimeout(2500);
await p.getByRole('option').filter({ hasText: /Larnaca/ }).first().click(); await p.waitForTimeout(4000);
await p.getByRole('button', { name: 'Заказать поездку' }).click(); await p.waitForTimeout(4000);
await p.screenshot({ path: S('c4') });
await b.close();
