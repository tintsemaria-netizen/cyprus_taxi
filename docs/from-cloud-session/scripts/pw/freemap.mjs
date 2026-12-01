import { chromium } from 'playwright-core';
const TOKEN = process.argv[2];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mk = async (geo) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: geo, permissions: ['geolocation'] });
// 1 passenger home (booking)
const pc = await mk({ latitude: 34.6745, longitude: 33.0420 });
await pc.addCookies([{ name: 'ily_welcome_seen', value: '1', domain: 'localhost', path: '/' }]);
const p = await pc.newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(12000);
await p.screenshot({ path: '/tmp/shots/F1-pax-home.png' });
// 2 passenger tracking
const t = await pc.newPage();
await t.goto(`http://localhost:3000/track#token=${TOKEN}`); await t.waitForTimeout(14000);
await t.screenshot({ path: '/tmp/shots/F2-pax-track.png' });
// 3 driver navigation (petros)
const dc = await mk({ latitude: 34.6800, longitude: 33.0380 });
const d = await dc.newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'petros', password: process.env.LOCAL_TEST_PASSWORD }) }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(15000);
await d.screenshot({ path: '/tmp/shots/F3-driver-nav.png' });
await b.close();
