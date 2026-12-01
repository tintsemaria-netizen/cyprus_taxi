import { chromium } from 'playwright-core';
import fs from 'fs';
const u = JSON.parse(fs.readFileSync('/tmp/prebook.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true };
for (const [k, file] of [['a', '31-prebook-host-proposal'], ['b', '32-prebook-guest-proposal']]) {
  const c = await b.newContext(mobile); await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
  const p = await c.newPage(); await p.goto(u[k]);
  await p.waitForSelector('[data-testid="share-proposal"]', { timeout: 20000 });
  await p.waitForTimeout(1000);
  await p.screenshot({ path: `/tmp/shots/${file}.png` });
}
await b.close();
