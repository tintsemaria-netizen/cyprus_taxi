import { chromium } from 'playwright-core';
import fs from 'fs';
const B = 'http://localhost:3000';
const trip = JSON.parse(fs.readFileSync('/tmp/trip.json', 'utf8')).url;
const rides = JSON.parse(fs.readFileSync('/tmp/rides.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6795, longitude: 33.0386, accuracy: 6 }, permissions: ['geolocation'] };
const results = [];
const probe = async (p, name) => {
  const r = await p.evaluate(() => {
    const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; const v = m[1].split(',').map((s) => parseFloat(s)); return v.length > 3 ? v[3] : 1; };
    const out = [];
    for (const [x, y] of [[12, 3], [195, 3], [378, 3], [12, 40], [378, 40]]) {
      let el = document.elementFromPoint(x, y); const hit = el;
      let painter = null, pinned = false;
      while (el && el !== document.documentElement) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.position === 'sticky') pinned = true;
        if (!painter && alpha(cs.backgroundColor) > 0) painter = { tag: el.tagName.toLowerCase(), cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 70), bg: cs.backgroundColor, a: alpha(cs.backgroundColor), blur: cs.backdropFilter !== 'none' ? cs.backdropFilter : '' };
        el = el.parentElement;
      }
      out.push({ x, y, hit: hit ? hit.tagName.toLowerCase() : null, painter, pinned });
    }
    return out;
  });
  const bad = r.filter((q) => q.y === 40 && q.painter && (q.painter.a < 1 || q.painter.blur || !q.pinned));
  results.push({ name, bad: bad.map((q) => `${q.x},${q.y} ${q.painter.tag}.${q.painter.cls} a=${q.painter.a}${q.painter.blur ? ' blur' : ''}${q.pinned ? '' : ' NOT-PINNED'}`), none: r.filter((q) => !q.painter).length });
  await p.screenshot({ path: `/tmp/audit/${name}.png` });
};
fs.mkdirSync('/tmp/audit', { recursive: true });
const errs = [];
const ctx = async () => { const c = await b.newContext(mobile); await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} }); c.on('page', (p) => p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)))); return c; };
// passenger signed out
let c = await ctx(); let p = await c.newPage();
for (const [n, u] of [['home-out', '/'], ['login', '/login'], ['register', '/register'], ['privacy', '/privacy'], ['terms', '/terms'], ['share', '/share'], ['driver-login', '/driver/login'], ['driver-register', '/driver/register'], ['staff-login', '/staff/login'], ['track', trip.replace('http://localhost:3000', '')]]) {
  await p.goto(B + u); await p.waitForTimeout(3500); await probe(p, n);
}
await c.close();
// passenger signed in
c = await ctx(); p = await c.newPage(); await p.goto(B + '/');
const email = `audit${Date.now()}@example.com`;
await p.evaluate(async (email) => { await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.LOCAL_TEST_PASSWORD, name: 'Audit' }) }); }, email);
const { execSync } = await import('child_process');
const sql = (q) => execSync(`psql "$DATABASE_URL" -Atc ${JSON.stringify(q)}`).toString().trim();
sql(`update "Booking" set "passengerId"=(select id from "Passenger" where email='${email}') where id in ('${rides.done}','${rides.noDriver}')`);
for (const [n, u] of [['home-in', '/'], ['account', '/account'], ['rides', '/rides'], ['ride', `/rides/${rides.done}`], ['receipt', `/rides/${rides.done}/receipt`], ['prebookings', '/prebookings']]) {
  await p.goto(B + u); await p.waitForTimeout(4000); await probe(p, n);
}
// menu open on home
await p.goto(B + '/'); await p.waitForTimeout(3000);
await p.locator('header button').last().click().catch(() => {}); await p.waitForTimeout(800); await probe(p, 'home-menu');
await c.close();
// driver
c = await ctx(); p = await c.newPage(); await p.goto(B + '/driver/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto(B + '/driver'); await p.waitForTimeout(6000); await probe(p, 'driver');
await c.close();
// staff
c = await ctx(); p = await c.newPage(); await p.goto(B + '/staff/login');
console.log('staff login', await p.evaluate(async () => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) })).status));
for (const [n, u] of [['dispatch', '/dispatch'], ['admin-drivers', '/admin/drivers'], ['admin-settings', '/admin/settings'], ['admin-analytics', '/admin/analytics'], ['admin-passengers', '/admin/passengers'], ['admin-vehicles', '/admin/vehicles'], ['admin-fixed', '/admin/fixed-prices'], ['admin-apps', '/admin/applications'], ['admin-rel', '/admin/reliability'], ['staff-security', '/staff/security']]) {
  await p.goto(B + u); await p.waitForTimeout(3500); await probe(p, n);
}
await b.close();
for (const r of results) console.log(r.bad.length ? 'BAD ' : 'ok  ', r.name.padEnd(16), r.bad.join(' | '), r.none ? `(no bg at ${r.none} pts)` : '');
console.log('errors:', errs.length ? [...new Set(errs)] : 'none');
