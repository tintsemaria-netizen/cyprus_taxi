import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'dark' });
await c.addCookies([{ name: 'il-y-locale', value: 'ru', url: 'http://localhost:3000' }]);
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/admin/fixed-prices'); await p.waitForTimeout(9000);
await p.getByRole('button', { name: 'Paphos (PFO)' }).click(); await p.waitForTimeout(2500);
await p.locator('[data-testid="zone-new"]').click(); await p.waitForTimeout(1500);
const map = p.locator('[data-testid="zone-map"]'); const box = await map.boundingBox();
const n = async () => (await p.locator('[data-testid="zone-form"] .text-xs.text-muted').first().textContent());
for (const [x, y] of [[0.3, 0.45], [0.6, 0.42], [0.65, 0.75], [0.3, 0.8]]) { await p.mouse.click(box.x + box.width * x, box.y + box.height * y); await p.waitForTimeout(700); }
console.log('after 4 clicks:', await n(), 'disabled?', await p.locator('[data-testid="zone-step-back"]').isDisabled());
// drag corner 2 somewhere else
await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.42); await p.mouse.down();
for (let i = 1; i <= 8; i++) { await p.mouse.move(box.x + box.width * (0.6 + i * 0.03), box.y + box.height * (0.42 - i * 0.02)); await p.waitForTimeout(40); }
await p.mouse.up(); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/330-undo-moved.png' });
await p.locator('[data-testid="zone-step-back"]').click(); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/331-undo-back.png' });
console.log('after 1 step back:', await n());
await p.locator('[data-testid="zone-step-back"]').click(); await p.waitForTimeout(600);
console.log('after 2 steps back:', await n());
console.log('errors:', errs.length ? errs : 'none');
await b.close();
