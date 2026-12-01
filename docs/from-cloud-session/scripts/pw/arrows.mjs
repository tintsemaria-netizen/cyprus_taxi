import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', colorScheme: 'dark' })).newPage();
await p.goto('http://localhost:3000/'); await p.waitForTimeout(2000);
const email = `t${Date.now()}@example.com`;
await p.evaluate((email) => fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ily-mutation': '1' }, body: JSON.stringify({ email, password: process.env.LOCAL_TEST_PASSWORD, name: 'Ilias' }) }), email);
const id = execSync(`psql "${process.env.DBU}" -tAc "update \\"Booking\\" set \\"passengerId\\"=(select id from \\"Passenger\\" where email='${email}') where id in (select id from \\"Booking\\" where status='COMPLETED' and \\"fareCents\\" is not null order by \\"createdAt\\" desc limit 3) returning id"`).toString().trim().split('\n')[0];
const shots = [['/rides','r1'],[`/rides/${id}`,'r2'],[`/rides/${id}/receipt`,'r3'],['/support','r4']];
for (const [u,n] of shots) { await p.goto('http://localhost:3000'+u); await p.waitForTimeout(4500); await p.screenshot({ path: `/tmp/shots/${n}.png` }); }
await b.close();
