import { chromium } from 'playwright-core';
import fs from 'node:fs';
const nogo = fs.readFileSync('/tmp/nogo-live.json', 'utf8');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', hasTouch: true, isMobile: true, geolocation: { latitude: +process.argv[2], longitude: +process.argv[3] }, permissions: ['geolocation'] });
await ctx.addCookies([{ name: 'ily_welcome_seen', value: '1', url: 'http://localhost:3000' }]);
await ctx.route('**/api/v1/no-go', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: nogo }));
const p = await ctx.newPage();
p.on('console', (m) => { if (/ILYDBG/.test(m.text())) console.log(m.text()); });
await p.goto('http://localhost:3000/');
for (const t of [3000, 6000, 10000]) { await p.waitForTimeout(t === 3000 ? 3000 : 3500); await p.screenshot({ path: `/tmp/shots/pfo-${process.argv[4]}-${t}.png` }); }
await b.close();
