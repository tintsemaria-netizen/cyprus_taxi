import { chromium } from 'playwright-core';
import fs from 'fs';
const { url } = JSON.parse(fs.readFileSync('/tmp/trip.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
c.on('request', (r) => { if (r.url().includes('/api/')) console.log('req', r.url().replace('http://localhost:3000', '').slice(0, 90)); });
const p = await c.newPage(); await p.goto(url); await p.waitForTimeout(7000);
console.log(await p.evaluate(async () => { const r = await fetch('/api/v1/track/view', { credentials: 'include' }); return r.status; }).catch(e=>String(e)));
await b.close();
