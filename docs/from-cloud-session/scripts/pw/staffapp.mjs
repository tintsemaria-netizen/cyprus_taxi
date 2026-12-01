import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ locale: 'ru-RU' })).newPage();
await p.goto('http://localhost:3000/staff'); await p.waitForTimeout(6000); console.log('signed out /staff →', p.url());
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/staff'); await p.waitForTimeout(6000); console.log('admin /staff →', p.url());
await p.evaluate(async () => { await fetch('/api/v1/auth/logout', { method: 'POST' }); await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }); });
await p.goto('http://localhost:3000/staff'); await p.waitForTimeout(6000); console.log('driver /staff →', p.url());
await b.close();
