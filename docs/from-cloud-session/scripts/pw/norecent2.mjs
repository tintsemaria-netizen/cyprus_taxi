import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6857, longitude: 33.0334 }, permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/');
const email = `irina${Date.now()}@example.com`;
console.log(await p.evaluate(async (email) => { const r = await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.LOCAL_TEST_PASSWORD, name: 'Irina' }) }); return r.status; }, email));
// give this passenger three past rides so there would be «recent trips»
execSync(`psql "$DATABASE_URL" -c "update \\"Booking\\" set \\"passengerId\\"=(select id from \\"Passenger\\" where email='${email}') where id in (select id from \\"Booking\\" where status<>'CANCELED' order by \\"createdAt\\" desc limit 3)"`, { stdio: 'inherit' });
await p.reload();
await p.waitForTimeout(7000);
console.log('quick-picks:', await p.locator('[data-testid="quick-picks"]').count(), 'recent rows:', await p.locator('[data-testid="quick-recent"]').count());
console.log('destinations api:', (await p.evaluate(async () => (await fetch('/api/v1/passenger/destinations')).text())).slice(0, 200));
await p.screenshot({ path: '/tmp/shots/92-two-recent.png' });
await b.close();
