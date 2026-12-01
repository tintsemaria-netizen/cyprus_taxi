import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A556B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36' });
await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = 'body{-webkit-text-size-adjust:300%}'; document.head.appendChild(st); }); });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/driver/login'); await p.waitForSelector('[data-testid=samsung-dark-hint]', { timeout: 60000 }); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/shots/S1.png' });
await p.click('[data-testid=samsung-dark-hint] .btn-primary'); await p.waitForTimeout(800);
console.log('after ok:', await p.locator('[data-testid=samsung-dark-hint]').count());
await p.screenshot({ path: '/tmp/shots/S2.png' });
await b.close();
