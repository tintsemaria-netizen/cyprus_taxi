import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--proxy-server=http://127.0.0.1:45219', '--ignore-certificate-errors'] });
const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', hasTouch: true, isMobile: true, geolocation: { latitude: +process.argv[2], longitude: +process.argv[3] }, permissions: ['geolocation'] });
await ctx.addCookies([{ name: 'ily_welcome_seen', value: '1', url: 'https://il-y.taxi' }]);
const p = await ctx.newPage();
p.on('console', (m) => { if (/ILYDBG|error/i.test(m.text())) console.log(m.text().slice(0, 200)); });
await p.goto('https://il-y.taxi/', { timeout: 60000 });
for (const t of [4, 8, 12]) { await p.waitForTimeout(4000); await p.screenshot({ path: `/tmp/shots/live-${process.argv[4]}-${t}.png` }); }
await b.close();
