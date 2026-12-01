import { chromium, devices } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const scheme of ['light', 'dark']) {
  for (const [base, tag] of [['https://il-y.taxi', 'live'], ['http://localhost:3000', 'new']]) {
    const c = await b.newContext({ ...devices['iPhone 13'], locale: 'ru-RU', colorScheme: scheme });
    const p = await c.newPage();
    const bgs = [];
    p.goto(base + '/login').catch(() => {});
    for (let i = 0; i < 25; i++) { await p.waitForTimeout(120); const bg = await p.evaluate(() => getComputedStyle(document.body || document.documentElement).backgroundColor).catch(() => '-'); if (bgs[bgs.length - 1] !== bg) bgs.push(bg); }
    console.log(tag, scheme, 'background changes:', bgs.join(' → '));
    await c.close();
  }
}
await b.close();
