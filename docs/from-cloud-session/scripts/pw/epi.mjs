import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.6745, longitude: 32.893 }, permissions: ['geolocation'] });
await ctx.addCookies([{ name: 'ily_welcome_seen', value: '1', url: 'http://localhost:3000' }]);
const d = await ctx.newPage();
await d.goto('http://localhost:3000/'); await d.waitForTimeout(9000);
await d.screenshot({ path: '/tmp/shots/epi.png' });
await b.close();
