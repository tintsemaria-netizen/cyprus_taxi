import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await p.goto('http://localhost:3000/welcome', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-testid=welcome-anim]');
for (let i = 0; i < 40; i++) { await p.screenshot({ path: `/tmp/shots/an-${String(i).padStart(2, '0')}.png`, clip: { x: 0, y: 60, width: 390, height: 640 } }); await p.waitForTimeout(170); }
await b.close();
