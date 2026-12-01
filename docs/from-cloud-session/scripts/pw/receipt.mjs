import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
const sql = (q) => execSync(`psql "$DATABASE_URL" -Atc ${JSON.stringify(q)}`).toString().trim();
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const loc of ['ru', 'en']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: loc === 'ru' ? 'ru-RU' : 'en-GB', isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await c.addInitScript((l) => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('il-y-locale', l); } catch {} }, loc);
  const p = await c.newPage();
  await p.goto('http://localhost:3000/');
  const email = `rc${loc}${Date.now()}@example.com`;
  await p.evaluate(async (email) => { await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.LOCAL_TEST_PASSWORD, name: 'Elena' }) }); }, email);
  const pid = sql(`select id from "Passenger" where email='${email}'`);
  const ids = sql(`select id from "Booking" order by "createdAt" desc limit 2 offset ${loc === 'ru' ? 0 : 2}`).split('\n');
  for (const [i, id] of ids.entries()) {
    sql(`update "Booking" set "passengerId"='${pid}', status='COMPLETED', "priceType"='REGULATED_FIXED', "fareCents"=${i ? 4910 : 4940} where id='${id}'`);
    sql(`delete from "Fare" where "bookingId"='${id}'`);
    sql(`insert into "Fare"(id,"bookingId","priceType","estimateCents","finalCents","waitingCents",basis) values (gen_random_uuid(),'${id}','REGULATED_FIXED',${i ? 4910 : 4940},${i ? 4910 : 4940},${i ? 0 : 380},'{}')`);
  }
  await p.goto('http://localhost:3000/rides'); await p.waitForTimeout(4000);
  await p.screenshot({ path: `/tmp/shots/95-rides-${loc}.png` });
  await p.goto(`http://localhost:3000/rides/${ids[0]}`); await p.waitForTimeout(4000);
  await p.screenshot({ path: `/tmp/shots/96-receipt-${loc}.png` });
  if (loc === 'ru') { await p.selectOption('[data-testid="receipt-lang"]', 'en'); await p.waitForTimeout(800); await p.screenshot({ path: `/tmp/shots/97-receipt-ru-app-en.png` }); }
  await c.close();
}
await b.close();
