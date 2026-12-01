import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true });
const p = await c.newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
const seed = process.argv[2] === 'seed';
if (seed) {
  await p.evaluate(async () => {
    const post = (path, body) => fetch('/api/v1/admin/accounting' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await post('/recurring', { kind: 'EXPENSE', amountCents: 9200, category: 'apple', counterparty: 'Apple Developer', every: 'YEAR', startDay: '2026-11-05', method: 'card' });
    await post('/recurring', { kind: 'EXPENSE', amountCents: 2400, category: 'server', counterparty: 'Hosting', every: 'MONTH', startDay: '2026-11-01', method: 'card' });
    await post('', { kind: 'INCOME', day: '2026-11-03', amountCents: 5000, category: 'subscription', counterparty: 'Andreas', method: 'bank', note: 'Подписка за ноябрь' });
    await post('', { kind: 'INCOME', day: '2026-11-04', amountCents: 5000, category: 'subscription', counterparty: 'Maria', method: 'cash' });
    await post('', { kind: 'EXPENSE', day: '2026-11-12', amountCents: 1500, category: 'domain', counterparty: 'il-y.taxi', method: 'card' });
    await post('', { kind: 'EXPENSE', day: '2026-11-18', amountCents: 12000, category: 'accountant', counterparty: 'Бухгалтер', method: 'bank' });
  });
}
await p.goto('http://localhost:3000/admin/accounting');
await p.waitForSelector('[data-testid="accounting"]', { timeout: 60000 });
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/acc-1.png', fullPage: true });
await p.getByTestId('acc-add-expense').click(); await p.waitForTimeout(500);
await p.getByTestId('acc-form').screenshot({ path: '/tmp/shots/acc-form.png' });
await p.getByRole('button', { name: 'Отмена' }).click();
await p.getByTestId('acc-year').click(); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/acc-year.png' });
const d = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, locale: 'ru-RU' });
const q = await d.newPage();
await q.goto('http://localhost:3000/staff/login');
await q.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await q.goto('http://localhost:3000/admin/accounting');
await q.waitForSelector('[data-testid="accounting"]', { timeout: 60000 }); await q.waitForTimeout(1200);
await q.screenshot({ path: '/tmp/shots/acc-desktop.png', fullPage: true });
await b.close();
