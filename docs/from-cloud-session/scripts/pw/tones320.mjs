import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark', geolocation: { latitude: 34.68, longitude: 33.038 }, permissions: ['geolocation'] });
const d = await ctx.newPage();
await d.goto('http://localhost:3000/driver/login');
await d.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'maria', password: process.env.LOCAL_TEST_PASSWORD }) }));
// Each melody is served and decodes in Chrome.
console.log(await d.evaluate(async () => { const ac = new AudioContext(); const r = []; for (const t of ['xylophone', 'bells', 'trill']) { const res = await fetch(`/sounds/offer-${t}.mp3`); const buf = await ac.decodeAudioData(await res.arrayBuffer()); r.push(`${t} ${res.status} ${buf.duration.toFixed(2)}s`); } return r.join(' | '); }));
await d.goto('http://localhost:3000/driver'); await d.waitForTimeout(8000);
await d.locator('[data-testid=driver-menu-btn]').click(); await d.waitForTimeout(1200);
await d.locator('[data-testid=drawer-app]').click(); await d.waitForTimeout(1500);
const s = d.getByTestId('order-sound'); await s.scrollIntoViewIfNeeded(); await d.getByTestId('tone-bells').click(); await d.waitForTimeout(800);
console.log('saved', await d.evaluate(() => localStorage.getItem('ily-offer-sound')));
await d.screenshot({ path: '/tmp/shots/tones320.png' });
await b.close();
