import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [loc, f] of [['ru-RU', 'ru'], ['el-GR', 'el']]) {
  const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: loc })).newPage();
  await c.goto('http://localhost:3000/welcome'); await c.waitForSelector('[data-testid="welcome-features"]', { timeout: 120000 }); await c.waitForTimeout(1500);
  await c.screenshot({ path: `/tmp/shots/welcome-${f}.png`, fullPage: true });
}
await b.close();
