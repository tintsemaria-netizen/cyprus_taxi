import { chromium } from 'playwright-core';
import fs from 'fs';
import { execSync } from 'child_process';
const { url } = JSON.parse(fs.readFileSync('/tmp/trip.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark' };
const errs = [];
const setup = async (ctx, name) => { await ctx.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} }); await ctx.route('**/api/v1/places/street**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ name: 'Archiepiskopou Makariou III Avenue' }) })); ctx.on('page', (p) => p.on('pageerror', (e) => errs.push(`${name}: ${e.message.slice(0, 150)}`))); };
const out = {};
// 1 passenger tracking
const c1 = await b.newContext(mobile); await setup(c1, 'track'); const p1 = await c1.newPage(); await p1.goto(url); await p1.waitForTimeout(8000);
out.trackChip = await p1.locator('[data-testid="street-chip"]').count(); await p1.screenshot({ path: '/tmp/shots/110-track.png' });
// 2 driver nav + prebookings
const c2 = await b.newContext({ ...mobile, geolocation: { latitude: 34.6795, longitude: 33.0386, accuracy: 6 }, permissions: ['geolocation'] }); await setup(c2, 'driver');
const p2 = await c2.newPage(); await p2.goto('http://localhost:3000/driver/login');
await p2.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p2.goto('http://localhost:3000/driver'); await p2.waitForTimeout(8000);
out.driverNav = await p2.locator('[data-testid="driver-nav"]').count(); out.driverChip = await p2.locator('[data-testid="street-chip"]').count();
await p2.screenshot({ path: '/tmp/shots/111-driver-nav.png' });
// 3 passenger home + rides + receipt
const c3 = await b.newContext({ ...mobile, geolocation: { latitude: 34.6857, longitude: 33.0334 }, permissions: ['geolocation'] }); await setup(c3, 'home');
const p3 = await c3.newPage(); await p3.goto('http://localhost:3000/');
const email = `smoke${Date.now()}@example.com`;
await p3.evaluate(async (email) => { await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.LOCAL_TEST_PASSWORD, name: 'Smoke' }) }); }, email);
const sql = (q) => execSync(`psql "$DATABASE_URL" -Atc ${JSON.stringify(q)}`).toString().trim();
const pid = sql(`select id from "Passenger" where email='${email}'`);
const rid = sql(`select "bookingId" from "Fare" order by "createdAt" desc limit 1`);
sql(`update "Booking" set "passengerId"='${pid}' where id in (select "bookingId" from "Fare" order by "createdAt" desc limit 3)`);
await p3.reload(); await p3.waitForTimeout(6000);
out.homeRecents = await p3.locator('[data-testid="quick-recent"]').count(); await p3.screenshot({ path: '/tmp/shots/112-home.png' });
await p3.goto('http://localhost:3000/rides'); await p3.waitForTimeout(4000); await p3.screenshot({ path: '/tmp/shots/113-rides.png' });
out.ridesApprox = (await p3.locator('body').innerText()).includes('≈');
await p3.goto(`http://localhost:3000/rides/${rid}`); await p3.waitForTimeout(4000);
out.receiptLang = await p3.locator('[data-testid="receipt-lang"]').inputValue().catch(() => 'none');
await p3.screenshot({ path: '/tmp/shots/114-receipt.png' });
console.log(JSON.stringify(out), 'errors:', errs.length ? errs : 'none');
await b.close();
