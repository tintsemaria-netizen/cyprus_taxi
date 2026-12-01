import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await p.goto('http://localhost:3000/support'); await p.waitForTimeout(5000);
await p.screenshot({ path: '/tmp/shots/s-support.png', fullPage: true });
await b.close();
