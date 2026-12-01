import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const l of ['ru', 'en']) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto(`file:///tmp/mail/${l}.html`); await p.waitForTimeout(800);
  await p.screenshot({ path: `/tmp/shots/98-mail-${l}.png`, fullPage: true });
}
await b.close();
