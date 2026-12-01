import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
import fs from 'fs';
const { url } = JSON.parse(fs.readFileSync('/tmp/trip.json', 'utf8'));
const A = { lat: 34.6795, lng: 33.0386 }, Bp = { lat: 34.6857, lng: 33.0334 };
const N = 40; const pathLngLat = Array.from({ length: N + 1 }, (_, i) => [A.lat + (Bp.lat - A.lat) * i / N, A.lng + (Bp.lng - A.lng) * i / N]);
const sql = (q) => execSync(`psql "$DATABASE_URL" -Atc ${JSON.stringify(q)}`).toString().trim();
const put = (f) => sql(`update "LatestDriverLocation" set lat=${A.lat + (Bp.lat - A.lat) * f}, lng=${A.lng + (Bp.lng - A.lng) * f}, "sampledAt"=now(), "receivedAt"=now(), sequence=sequence+1 where "driverId"=(select id from "Driver" where "publicName"='Andreas')`);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
await c.route('**/api/v1/routes/estimate', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ available: true, distanceM: 900, durationSec: 90, path: pathLngLat }) }));
const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
let f = 0; put(f);
await p.goto(url); await p.waitForTimeout(4000);
for (let i = 0; i < 4; i++) { f += 0.06; put(f); await p.waitForTimeout(3000); } // ≈ 55 m / 3 s ≈ 66 km/h
const pos = async () => p.evaluate(() => { const v = [...document.querySelectorAll('*')].find((e) => e.getAttribute && e.getAttribute('title') === 'Ваш водитель' || e.getAttribute?.('aria-label') === 'Ваш водитель'); const r = v?.getBoundingClientRect(); return r ? `${Math.round(r.x)},${Math.round(r.y)}` : 'n/a'; });
console.log('before:', await pos(), 'approx note', await p.locator('[data-testid="gps-approx"]').count());
await p.screenshot({ path: '/tmp/shots/190-pax-before.png' });
await p.waitForTimeout(16000); // tunnel: no new samples
console.log('16 s without GPS:', await pos(), 'approx note', await p.locator('[data-testid="gps-approx"]').count());
await p.screenshot({ path: '/tmp/shots/191-pax-tunnel.png' });
f += 0.06 * 6; put(f); await p.waitForTimeout(7000);
console.log('back:', await pos(), 'approx note', await p.locator('[data-testid="gps-approx"]').count());
await p.screenshot({ path: '/tmp/shots/192-pax-after.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
