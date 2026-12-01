import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 }); p.on('console', (m) => console.log('C', m.text().slice(0, 150))); p.on('pageerror', (e) => console.log('E', e.message.slice(0, 150)));
for (const s of ['dark', 'fiord', 'liberty', 'positron', 'esri']) {
  await p.goto(`http://localhost:8099/index.html?s=${s}&lat=34.6745&lng=33.0420&z=15`);
  try { await p.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }); } catch { console.log(s, 'timeout'); }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `/tmp/shots/M-${s}.png` });
  console.log(s, 'ok');
}
await b.close();
