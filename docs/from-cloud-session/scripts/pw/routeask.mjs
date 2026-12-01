import { chromium } from 'playwright-core';
import fs from 'fs';
const [w, h, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const tok = fs.readFileSync('/tmp/tok.txt', 'utf8').trim();
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' });
await ctx.addCookies([{ name: 'ily_welcome_seen', value: '1', url: 'http://localhost:3000' }]);
const d = await ctx.newPage();
await d.goto('http://localhost:3000/track#token=' + tok);
await d.getByTestId('route-ask').waitFor({ timeout: 120000 });
await d.waitForTimeout(800);
await d.screenshot({ path: out });
if (process.argv[5] === 'yes') { await d.getByTestId('route-ask-yes').click(); await d.waitForTimeout(2500); console.log('after yes: sheet', await d.getByTestId('route-ask').count()); }
await b.close();
