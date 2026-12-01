import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
// postcode zone for Paphos town 8010 too, so we see two areas
await p.evaluate(async () => { const r = await (await fetch('/api/v1/admin/fixed-zones')).json(); const d = r.data ?? r; if (!d.zones.some((z) => z.name === 'Хлорака')) await fetch('/api/v1/admin/fixed-zones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ airport: 'PFO', name: 'Хлорака', postcodes: ['8045'], comfortCents: 3000, xlCents: 4200 }) }); });
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(8000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(3500);
await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/380-map-codes.png' });
const rows = p.locator('[data-testid="zone-row"]');
const n = await rows.count(); let idx = -1; for (let i = 0; i < n; i++) if ((await rows.nth(i).innerText()).includes('Пояс 2')) idx = i;
await rows.nth(idx).getByText('Изменить').click(); await p.waitForTimeout(2500);
await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('[data-testid="zone-map"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
const pts = await p.locator('[data-testid="zone-map"] .maplibregl-marker').evaluateAll((els) => els.filter((e) => e.offsetWidth > 12 && !e.textContent).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
const box = await p.locator('[data-testid="zone-map"]').boundingBox();
const left = pts.reduce((a, q) => (q[0] < a[0] ? q : a));
const tx = box.x + box.width * 0.5, ty = box.y + box.height * 0.5;
await p.mouse.move(left[0], left[1]); await p.mouse.down();
for (let i = 1; i <= 10; i++) { await p.mouse.move(left[0] + (tx - left[0]) * 0.75 * i / 10, left[1] + (ty - left[1]) * 0.75 * i / 10); await p.waitForTimeout(30); }
await p.mouse.up(); await p.waitForTimeout(900);
await p.screenshot({ path: '/tmp/shots/381-belt-pulls-centre.png' });
await p.locator('[data-testid="zone-step-back"]').click(); await p.waitForTimeout(900);
await p.screenshot({ path: '/tmp/shots/382-step-back.png' });
// again, and save this time: both zones saved
await p.mouse.move(left[0], left[1]); await p.mouse.down();
for (let i = 1; i <= 10; i++) { await p.mouse.move(left[0] + (tx - left[0]) * 0.75 * i / 10, left[1] + (ty - left[1]) * 0.75 * i / 10); await p.waitForTimeout(30); }
await p.mouse.up(); await p.waitForTimeout(800);
await p.locator('[data-testid="zone-save"]').click(); await p.waitForTimeout(2500);
console.log('save msg:', await p.locator('[data-testid="zone-msg"]').innerText().catch(() => '-'));
const z = await p.evaluate(async () => { const r = await (await fetch('/api/v1/admin/fixed-zones')).json(); const d = r.data ?? r; return d.zones.map((z) => `${z.name}:${z.polygon.length}`).join(' | '); });
console.log('zones now:', z);
console.log('errors:', errs.length ? errs : 'none');
await b.close();
