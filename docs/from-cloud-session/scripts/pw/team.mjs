import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true }); return c.newPage(); };
const login = async (p, l, pw) => { await p.goto('http://localhost:3000/staff/login'); return p.evaluate(async ([l, pw]) => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: l, password: pw }) })).status, [l, pw]); };
const o = await mk();
await login(o, 'admin', process.env.LOCAL_TEST_PASSWORD);
const login2 = 'nikos' + Date.now().toString(36).slice(-4);
const created = await o.evaluate(async (l) => (await fetch('/api/v1/admin/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: l, displayName: 'Никос', role: 'ADMIN' }) })).json(), login2);
// The new admin makes two changes.
const a = await mk();
console.log('login2', await login(a, login2, created.temporaryPassword));
await a.evaluate(async () => {
  await fetch('/api/v1/admin/min-fares', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Paphos', polygon: [{ lat: 34.77, lng: 32.40 }, { lat: 34.80, lng: 32.45 }, { lat: 34.74, lng: 32.47 }], comfortCents: 2500, xlCents: 3500, active: false }) });
  await fetch('/api/v1/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
});
await o.goto('http://localhost:3000/admin/staff'); await o.waitForSelector('[data-testid="team-row"]', { timeout: 60000 }); await o.waitForTimeout(800);
await o.screenshot({ path: '/tmp/shots/sa-staff.png' });
await o.goto('http://localhost:3000/admin/changes'); await o.waitForSelector('[data-testid="change-row"]', { timeout: 60000 }); await o.waitForTimeout(800);
await o.screenshot({ path: '/tmp/shots/sa-changes.png' });
const d = await (await b.newContext({ viewport: { width: 1280, height: 700 }, locale: 'ru-RU' })).newPage();
await login(d, 'admin', process.env.LOCAL_TEST_PASSWORD); await d.goto('http://localhost:3000/admin/staff'); await d.waitForSelector('[data-testid="team-row"]'); await d.waitForTimeout(800);
await d.screenshot({ path: '/tmp/shots/sa-desktop.png' });
await b.close();
