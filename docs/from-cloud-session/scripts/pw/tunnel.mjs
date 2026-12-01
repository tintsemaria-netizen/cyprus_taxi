import { chromium } from 'playwright-core';
// A straight 2 km road from the car towards the pickup (NW), 20 m vertices.
const A = { lat: 34.6795, lng: 33.0386 }, Bp = { lat: 34.6957, lng: 33.0234 };
const N = 100; const path = Array.from({ length: N + 1 }, (_, i) => [A.lat + (Bp.lat - A.lat) * i / N, A.lng + (Bp.lng - A.lng) * i / N]);
const at = (f) => ({ latitude: A.lat + (Bp.lat - A.lat) * f, longitude: A.lng + (Bp.lng - A.lng) * f, accuracy: 6 });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: at(0), permissions: ['geolocation'] });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {}
  // In the tunnel the phone has no fix at all: getCurrentPosition times out.
  const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
  navigator.geolocation.getCurrentPosition = (ok, err, o) => { if (window.__tunnel) { setTimeout(() => err && err({ code: 3, message: 'timeout', TIMEOUT: 3 }), 500); return; } orig(ok, err, o); };
});
await c.route('**/api/v1/driver/navigation', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ available: true, distanceM: 2200, durationSec: 160, path, steps: [{ at: 0, maneuver: 'DEPART', text: 'Head NW', distanceM: 2200 }] }) }));
await c.route('**/api/v1/places/street**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ name: 'A6 Limassol–Paphos' }) }));
const p = await c.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
await p.goto('http://localhost:3000/driver/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/driver'); await p.waitForTimeout(5000);
// drive at ~72 km/h: 20 m per second (1/110 of the 2.2 km line ≈ 20 m)
let f = 0;
for (let i = 0; i < 8; i++) { f += 0.0091; await c.setGeolocation(at(f)); await p.waitForTimeout(1000); }
const carX = async () => p.evaluate(() => { const el = document.querySelector('[data-testid="driver-nav"] .maplibregl-marker, [data-testid="driver-nav"] [class*="marker"]'); const r = el?.getBoundingClientRect(); return r ? Math.round(r.x) + ',' + Math.round(r.y) : null; });
console.log('before tunnel: chip', await p.locator('[data-testid="no-gps-chip"]').count());
await p.screenshot({ path: '/tmp/shots/180-before.png' });
// tunnel: no fixes for 12 s
await p.evaluate(() => { window.__tunnel = true; });
await p.waitForTimeout(6000);
console.log('6 s in tunnel: chip', await p.locator('[data-testid="no-gps-chip"]').count());
await p.screenshot({ path: '/tmp/shots/181-tunnel-6s.png' });
await p.waitForTimeout(6000);
console.log('12 s in tunnel: chip', await p.locator('[data-testid="no-gps-chip"]').count());
await p.screenshot({ path: '/tmp/shots/182-tunnel-12s.png' });
// out of the tunnel: the real fix is ~12 s * 20 m = 240 m further on
f += 0.0091 * 12; await p.evaluate(() => { window.__tunnel = false; }); await c.setGeolocation(at(f)); await p.waitForTimeout(300);
await p.screenshot({ path: '/tmp/shots/183-exit-glide.png' });
await p.waitForTimeout(1500);
console.log('after exit: chip', await p.locator('[data-testid="no-gps-chip"]').count());
await p.screenshot({ path: '/tmp/shots/184-after.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
