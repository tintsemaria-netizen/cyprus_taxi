import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', geolocation: { latitude: 34.6720, longitude: 33.0430 }, permissions: ['geolocation'] })).newPage();
await c.goto('http://localhost:3000/'); await c.waitForTimeout(1500);
await c.evaluate(() => sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.6720, lng: 33.0430, label: 'Limassol Marina' }, d: { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' }, s: null, c: 'COMFORT' })));
await c.goto('http://localhost:3000/'); await c.waitForTimeout(9000);
const chips = await c.locator('[data-testid="schedule-chip"]').count();
if (!chips) { await c.locator('[aria-expanded="false"]').first().focus().catch(() => {}); await c.keyboard.press('Enter'); await c.waitForTimeout(1500); }
console.log('chips', await c.locator('[data-testid="schedule-chip"]').count()); await c.screenshot({ path: '/tmp/shots/an-dbg.png' }); console.log(JSON.stringify(await c.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((x) => /sched|clock|when|time/i.test(x)))));
await c.locator('[data-testid="schedule-chip"]').first().click({ force: true }); await c.waitForTimeout(2500);
await c.locator('[data-testid="share-options"] label').click({ force: true }); await c.waitForTimeout(1500);
const arrive = c.locator('text=ко времени').first();
console.log('arrive mode btn', await arrive.count());
await arrive.click({ force: true }).catch(() => {}); await c.waitForTimeout(1500);
const hint = c.locator('[data-testid="arrive-hint"]');
console.log('hint', await hint.count());
if (await hint.count()) await hint.scrollIntoViewIfNeeded();
await c.screenshot({ path: '/tmp/shots/arrive-note.png' });
await b.close();
