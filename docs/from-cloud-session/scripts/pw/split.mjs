import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1200, height: 820 }, locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
for (const [u, f] of [['pickup-points', 'split-points'], ['no-go', 'split-nogo']]) {
  await p.goto('http://localhost:3000/admin/' + u); await p.waitForSelector('[data-testid="nogo-new"]', { timeout: 180000 }); await p.waitForTimeout(8000);
  await p.screenshot({ path: `/tmp/shots/${f}.png` });
}
await b.close();
