import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ locale: 'ru-RU' })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://localhost:3000/staff/login'); await p.waitForTimeout(5000); console.log('signed out /staff/login stays →', p.url());
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/staff/login'); await p.waitForTimeout(5000); console.log('admin /staff/login →', p.url());
await p.evaluate(async () => { await fetch('/api/v1/auth/logout', { method: 'POST' }); await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }); });
await p.goto('http://localhost:3000/driver/login'); await p.waitForTimeout(5000); console.log('driver /driver/login →', p.url());
// home-screen look
await p.setViewportSize({ width: 390, height: 300 });
await p.setContent(`<body style="margin:0;background:linear-gradient(160deg,#3a4b6b,#1d2433);height:300px;display:flex;gap:34px;justify-content:center;align-items:center;font:600 13px -apple-system,Inter,Arial;color:#fff">
${[['/icons/apple-touch-icon.png','IL-Y'],['/icons/driver-apple-touch-icon.png','IL-Y Driver'],['/icons/admin-apple-touch-icon.png','IL-Y Admin']].map(([s,n])=>`<div style="text-align:center"><img src="http://localhost:3000${s}" style="width:76px;height:76px;border-radius:18px;display:block;margin:0 auto 8px"><div>${n}</div></div>`).join('')}</body>`);
await p.waitForTimeout(1500); await p.screenshot({ path: '/tmp/shots/410-home-icons.png' });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
