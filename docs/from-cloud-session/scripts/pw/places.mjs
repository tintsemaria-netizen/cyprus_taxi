import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
const shots = [['P1', 34.6880, 33.0480, 13.6], ['P2', 34.6745, 33.0420, 16.2], ['P3', 34.7050, 33.0950, 15.2]];
for (const [n, lat, lng, z] of shots) {
  await p.goto(`http://localhost:8099/places.html?lat=${lat}&lng=${lng}&z=${z}`);
  try { await p.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }); } catch { console.log(n, 'timeout'); }
  await p.waitForTimeout(2500); await p.screenshot({ path: `/tmp/shots/${n}.png` });
}
await b.close();
