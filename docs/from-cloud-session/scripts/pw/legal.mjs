import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
for (const n of ['support','privacy','terms']) { await p.goto('http://localhost:3000/'+n); await p.waitForTimeout(4000); await p.screenshot({ path: `/tmp/shots/L-${n}.png`, fullPage: true }); }
await b.close();
