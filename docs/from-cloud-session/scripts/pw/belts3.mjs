import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(8000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(2500);
// 1) edit «Пояс 2»
const rows = p.locator('[data-testid="zone-row"]');
const n = await rows.count(); let idx = -1; for (let i = 0; i < n; i++) if ((await rows.nth(i).innerText()).includes('Пояс 2')) idx = i;
await rows.nth(idx).getByText('Изменить').click(); await p.waitForTimeout(2500);
console.log('hint:', await p.locator('[data-testid="zone-hint"]').innerText());
console.log('from:', await p.locator('[data-testid="belt-from"]').innerText());
await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded();
await p.screenshot({ path: '/tmp/shots/370b.png' });
// 2) drag the lowest corner deep into the centre → save → refused
const pts = await p.locator('[data-testid="zone-map"] .maplibregl-marker').evaluateAll((els) => els.filter((e) => e.offsetWidth > 12).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
const box = await p.locator('[data-testid="zone-map"]').boundingBox();
const top = pts.reduce((a, q) => (q[0] < a[0] ? q : a)); // leftmost corner
await p.mouse.move(top[0], top[1]); await p.mouse.down();
const tx = box.x + box.width * 0.5, ty = box.y + box.height * 0.5;
for (let i = 1; i <= 10; i++) { await p.mouse.move(top[0] + (tx - top[0]) * i / 10, top[1] + (ty - top[1]) * i / 10); await p.waitForTimeout(30); }
await p.mouse.up(); await p.waitForTimeout(600);
await p.locator('[data-testid="zone-save"]').click(); await p.waitForTimeout(1500);
console.log('save msg:', await p.locator('[data-testid="zone-msg"]').innerText().catch(() => '-'));
await p.screenshot({ path: '/tmp/shots/371-belt-cut.png' });
await p.getByRole('button', { name: 'Отмена' }).click().catch(() => {}); await p.waitForTimeout(800);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
