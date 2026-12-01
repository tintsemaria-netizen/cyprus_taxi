import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const a = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await a.goto('http://localhost:3000/staff/login');
await a.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await a.goto('http://localhost:3000/admin/pickup-points'); await a.waitForSelector('[data-testid="nogo-new"]', { timeout: 180000 }); await a.waitForTimeout(5000);
await a.locator('[data-testid="nogo-row"]').filter({ hasText: 'Аэропорт Ларнаки' }).locator('text=Изменить').click();
await a.waitForTimeout(4000);
await a.click('[data-testid="nogo-mode-drop"]'); await a.waitForTimeout(1500);
await a.screenshot({ path: '/tmp/shots/adm-1.png', clip: { x: 40, y: 200, width: 770, height: 400 } });
// drag the «Выход B» logo 80 px to the right
const pins = await a.evaluate(() => [...document.querySelectorAll('.maplibregl-marker')].filter((e) => e.textContent?.includes('Выход B')).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height - 20]; }));
console.log('pin', JSON.stringify(pins));
if (pins[0]) { const [x, y] = pins[0]; await a.mouse.move(x, y); await a.mouse.down(); for (let i = 1; i <= 10; i++) { await a.mouse.move(x + i * 8, y + i * 3); await a.waitForTimeout(30); } await a.waitForTimeout(300); console.log('lift', await a.evaluate(() => document.querySelectorAll('.maplibregl-marker[data-lift="1"]').length)); await a.screenshot({ path: '/tmp/shots/adm-lift.png', clip: { x: 40, y: 200, width: 770, height: 400 } }); await a.mouse.up(); }
await a.waitForTimeout(1500);
console.log('after', await a.evaluate(() => document.querySelectorAll('.maplibregl-marker[data-lift="1"]').length)); await a.screenshot({ path: '/tmp/shots/adm-2.png', clip: { x: 40, y: 200, width: 770, height: 400 } });
await b.close();
