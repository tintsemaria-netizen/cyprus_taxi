import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext()).newPage();
await p.goto('http://localhost:3000/staff/login');
await p.evaluate(() => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
console.log(await p.evaluate(async () => (await fetch('/api/v1/admin/changes/count')).text()));
await b.close();
